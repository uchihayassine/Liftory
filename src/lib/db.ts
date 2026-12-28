import Dexie, { type Table } from 'dexie';
import { t } from '@/i18n';
import { DEFAULT_SETTINGS } from './types';
import type {
  BodyWeight, Exercise, Photo, Routine, RoutineExercise, Session, SessionExercise, Settings, StravaActivity, WorkoutSet,
} from './types';

/** The active workout lives in its own table under one fixed key, so there can never be two. */
type ActiveRow = { key: 'active'; session: Session };
/** A temporary copy of runs and rides, replaced as a whole. It is not part of backups. */
type StravaRow = { key: 'activities'; fetchedAt: number; activities: StravaActivity[] };

export const db = new Dexie('liftory') as Dexie & {
  settings: Table<Settings, string>;
  exercises: Table<Exercise, string>;
  routines: Table<Routine, string>;
  sessions: Table<Session, string>;
  active: Table<ActiveRow, string>;
  bodyWeights: Table<BodyWeight, string>;
  photos: Table<Photo, string>;
  strava: Table<StravaRow, string>;
};

db.version(1).stores({
  settings: 'id',
  exercises: 'id',
  routines: 'id',
  sessions: 'id, startedAt',
  active: 'key',
  bodyWeights: 'id',
  photos: 'id, order',
});
// Photos are in color since the Glass look. Before it, black and white was on without anyone choosing it.
db.version(2).upgrade((tx) => tx.table('settings').toCollection().modify({ photoMono: false }));
db.version(3).stores({ strava: 'key' });

/** crypto.randomUUID is missing on plain http, for example when testing over the local network. */
export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- Settings ----

export const getSettings = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...(await db.settings.get('me')) });

export const saveSettings = (patch: Partial<Settings>) =>
  db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...patch, id: 'me' });
  });

// ---- Building workouts ----

export const blankSet = (patch: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: newId(), type: 'working', loadKg: null, reps: null, rpe: null, done: false, ...patch,
});

export function toSessionExercise(e: Exercise, plan?: RoutineExercise): SessionExercise {
  return {
    id: newId(),
    exerciseId: e.id,
    name: e.name,
    primary: e.primary,
    equipment: e.equipment,
    kind: e.kind,
    perHand: e.perHand,
    restSec: plan?.restSec ?? null,
    target: plan ? { repMin: plan.repMin, repMax: plan.repMax } : null,
    notes: plan?.notes ?? '',
    sets: Array.from({ length: plan?.sets ?? 3 }, () => blankSet()),
  };
}

const emptySession = (name: string): Session => ({
  id: newId(), name, routineId: null, startedAt: Date.now(), finishedAt: null, pausedMs: 0, pausedAt: null,
  notes: '', exercises: [], rest: null, updatedAt: Date.now(),
});

export function sessionFromRoutine(routine: Routine, find: (id: string) => Exercise | undefined): Session {
  return {
    ...emptySession(routine.name),
    routineId: routine.id,
    exercises: routine.exercises.flatMap((plan) => {
      const exercise = find(plan.exerciseId);
      return exercise ? [toSessionExercise(exercise, plan)] : [];
    }),
  };
}

/** A fresh workout holding the completed sets of an old one, not yet ticked. */
export const sessionFromRepeat = (old: Session): Session => ({
  ...emptySession(old.name),
  routineId: old.routineId,
  exercises: old.exercises
    .filter((e) => e.sets.some((s) => s.done))
    .map((e) => ({
      ...structuredClone(e),
      id: newId(),
      sets: e.sets.filter((s) => s.done).map((s) => ({ ...s, id: newId(), rpe: null, done: false })),
    })),
});

export const sessionEmpty = () => emptySession(t('Workout'));

// ---- Active workout ----

export const getActive = async () => (await db.active.get('active'))?.session ?? null;

/** Returns false, changing nothing, when a workout is already in progress. */
export const startSession = (session: Session) =>
  db.transaction('rw', db.active, async () => {
    if (await db.active.get('active')) return false;
    await db.active.add({ key: 'active', session });
    return true;
  });

export type Mutate = (change: (session: Session) => void) => Promise<unknown>;

export const editActive: Mutate = (change) =>
  db.transaction('rw', db.active, async () => {
    const row = await db.active.get('active');
    if (!row) return;
    change(row.session);
    row.session.updatedAt = Date.now();
    await db.active.put(row);
  });

export const discardActive = () => db.active.delete('active');

const withoutUnfinished = (exercises: SessionExercise[]) =>
  exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);

/**
 * Moves the active workout into history in a single transaction. A second call finds nothing
 * active and does nothing, so a double tap cannot save twice.
 */
export const finishActive = () =>
  db.transaction('rw', db.active, db.sessions, async () => {
    const session = await getActive();
    if (!session) return null;
    const exercises = withoutUnfinished(session.exercises);
    if (!exercises.length) return null;
    const now = Date.now();
    await db.sessions.put({
      ...session,
      exercises,
      finishedAt: session.pausedAt ?? now,
      pausedAt: null,
      rest: null,
      updatedAt: now,
    });
    await db.active.delete('active');
    return session.id;
  });

// ---- History ----

export const editSession = (id: string): Mutate => (change) =>
  db.transaction('rw', db.sessions, async () => {
    const session = await db.sessions.get(id);
    if (!session) return;
    change(session);
    session.updatedAt = Date.now();
    await db.sessions.put(session);
  });

export const tidySession = (id: string) =>
  editSession(id)((s) => {
    s.exercises = withoutUnfinished(s.exercises);
  });

/** Deletes a finished workout and returns a function that puts it back. */
export async function deleteSession(session: Session) {
  await db.sessions.delete(session.id);
  return () => db.sessions.put(session);
}

// ---- Routines ----

export async function createRoutine(name: string) {
  const now = Date.now();
  const routine: Routine = { id: newId(), name, notes: '', days: [], exercises: [], createdAt: now, updatedAt: now };
  await db.routines.add(routine);
  return routine.id;
}

export const editRoutine = (id: string) => (change: (routine: Routine) => void) =>
  db.transaction('rw', db.routines, async () => {
    const routine = await db.routines.get(id);
    if (!routine) return;
    change(routine);
    routine.updatedAt = Date.now();
    await db.routines.put(routine);
  });

export async function duplicateRoutine(routine: Routine) {
  const now = Date.now();
  const copy: Routine = {
    ...structuredClone(routine), id: newId(), name: `${routine.name} (${t('copy')})`, days: [], createdAt: now, updatedAt: now,
  };
  await db.routines.add(copy);
}

/** Moves an item one place up or down, in place. */
export function moveItem<T extends { id: string }>(list: T[], id: string, by: -1 | 1) {
  const from = list.findIndex((x) => x.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
}

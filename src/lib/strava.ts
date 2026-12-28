import { STRAVA_BY_MUSCLE, STRAVA_EXERCISES } from '@/data/strava-exercises';
import { t } from '@/i18n';
import { activeMs } from './calc';
import { db, editSession, getSettings, saveSettings } from './db';
import { describeSet } from './labels';
import type { Session, StravaActivity, Unit } from './types';

/** Strava allows its data to be kept for seven days at most. */
const KEEP_MS = 7 * 86_400_000;
const REFRESH_MS = 15 * 60_000;

export const stravaUrl = (id: string) => `https://www.strava.com/activities/${id}`;

/** A workout in Strava's format. Weights are in kg, per hand for dumbbells, as they are logged. */
export function toStravaWorkout(s: Session) {
  const seconds = (ms: number) => Math.max(1, Math.round(ms / 1000));
  return {
    version: '1.0',
    start_time: new Date(s.startedAt).toISOString(),
    utc_offset: -new Date(s.startedAt).getTimezoneOffset() * 60,
    elapsed_time: seconds((s.finishedAt ?? s.startedAt) - s.startedAt),
    active_time: seconds(activeMs(s, s.startedAt)),
    creator: { name: 'Liftory' },
    sets: s.exercises.flatMap((e) =>
      e.sets.filter((x) => x.done).map((x) => ({
        exercise_type: STRAVA_EXERCISES[e.exerciseId] ?? STRAVA_BY_MUSCLE[e.primary],
        ...(x.reps && { repetitions: x.reps }),
        // Help from an assisted machine is not weight lifted.
        ...(x.loadKg && e.kind !== 'assisted' && { weight: Math.round(x.loadKg * 100) / 100 }),
      })),
    ),
  };
}

/** The sets in words, because Strava has no name for some exercises. Notes are private and stay out. */
export const stravaDescription = (s: Session, unit: Unit) =>
  s.exercises
    .map((e) => ({ e, done: e.sets.filter((x) => x.done) }))
    .filter(({ done }) => done.length)
    .map(({ e, done }) => `${e.name}${e.perHand ? ` (${t('Weight per hand')})` : ''}: ${done.map((x) => describeSet(x, e.kind, unit)).join(', ')}`)
    .join('\n');

export type StravaProblem = 'signed-out' | 'processing' | 'busy' | 'refused' | 'offline' | 'strava';

async function call<T>(action: string, body?: unknown): Promise<{ data: T } | { problem: StravaProblem }> {
  let response: Response;
  try {
    response = await fetch(`/api/strava/${action}/`, {
      cache: 'no-store',
      ...(body !== undefined && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    return { problem: 'offline' };
  }
  if (response.status === 200) return { data: (await response.json()) as T };
  if (response.status === 401) {
    await forget();
    return { problem: 'signed-out' };
  }
  const problems: Record<number, StravaProblem> = { 202: 'processing', 422: 'refused', 429: 'busy' };
  return { problem: problems[response.status] ?? 'strava' };
}

const forget = async () => {
  await db.strava.clear();
  await saveSettings({ stravaConnected: false });
};

/** Sends a finished workout and remembers the activity it became. */
export async function sendToStrava(s: Session, unit: Unit): Promise<StravaProblem | null> {
  const result = await call<{ activityId: string }>('upload', {
    id: s.id, name: s.name, description: stravaDescription(s, unit), workout: toStravaWorkout(s),
  });
  if ('problem' in result) return result.problem;
  await editSession(s.id)((x) => {
    x.stravaId = result.data.activityId;
  });
  return null;
}

let syncing = false;

/** Fetches runs and rides when connected, at most every 15 minutes unless asked, and drops them once too old. */
export async function syncStrava(now = false): Promise<StravaProblem | null> {
  if (syncing || !(await getSettings()).stravaConnected) return null;
  const age = Date.now() - ((await db.strava.get('activities'))?.fetchedAt ?? 0);
  if (age > KEEP_MS) await db.strava.clear();
  if (!now && age < REFRESH_MS) return null;
  syncing = true;
  try {
    const result = await call<StravaActivity[]>('activities');
    if ('problem' in result) return result.problem;
    await db.strava.put({ key: 'activities', fetchedAt: Date.now(), activities: result.data });
    return null;
  } finally {
    syncing = false;
  }
}

/** Ends the access at Strava and removes everything that came from it. */
export async function disconnectStrava(): Promise<StravaProblem | null> {
  const result = await call('disconnect', {});
  if ('problem' in result && result.problem !== 'signed-out') return result.problem;
  await forget();
  await db.sessions.toCollection().modify((s) => {
    delete s.stravaId;
  });
  return null;
}

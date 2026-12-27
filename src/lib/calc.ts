import { addDays, dayKey, startOfWeek } from './dates';
import type { Muscle, Routine, Session, SessionExercise, WorkoutSet } from './types';

export const newestFirst = (a: Session, b: Session) => b.startedAt - a.startedAt;

/** A set that counts towards progress: completed, with reps, and not a warm-up. */
export const isCounted = (s: WorkoutSet) => s.done && s.type !== 'warmup' && !!s.reps;

export const countedSets = (e: SessionExercise) => e.sets.filter(isCounted);

/**
 * Load × reps over counted sets, in kg. Dumbbell loads are logged per hand, so they count twice.
 * Bodyweight and assisted lifts return 0: their reps are reported separately.
 */
export function exerciseVolume(e: SessionExercise) {
  if (e.kind !== 'weighted') return 0;
  const hands = e.perHand ? 2 : 1;
  return countedSets(e).reduce((sum, s) => sum + (s.loadKg ?? 0) * (s.reps ?? 0) * hands, 0);
}

export const sessionVolume = (s: Session) => s.exercises.reduce((sum, e) => sum + exerciseVolume(e), 0);

export const sessionSetCount = (s: Session) => s.exercises.reduce((n, e) => n + countedSets(e).length, 0);

export const unweightedReps = (s: Session) =>
  s.exercises
    .filter((e) => e.kind !== 'weighted')
    .reduce((n, e) => n + countedSets(e).reduce((m, x) => m + (x.reps ?? 0), 0), 0);

/** Time spent training, without pauses. */
export function activeMs(s: Session, now: number) {
  const end = s.finishedAt ?? s.pausedAt ?? now;
  return Math.max(0, end - s.startedAt - s.pausedMs);
}

/** The actual load for a single, the Epley estimate for 2 to 10 reps, otherwise unsupported. */
export function estimate1RM(loadKg: number, reps: number): number | null {
  if (loadKg <= 0) return null;
  if (reps === 1) return loadKg;
  if (reps >= 2 && reps <= 10) return loadKg * (1 + reps / 30);
  return null;
}

export type Metric = 'load' | 'e1rm' | 'volume' | 'reps';

export function exerciseMetric(e: SessionExercise, metric: Metric): number | null {
  const sets = countedSets(e);
  if (!sets.length) return null;
  if (metric === 'reps') return Math.max(...sets.map((s) => s.reps ?? 0));
  if (e.kind !== 'weighted') return null;
  if (metric === 'volume') return exerciseVolume(e);
  const values = sets
    .map((s) => (metric === 'load' ? s.loadKg : estimate1RM(s.loadKg ?? 0, s.reps ?? 0)))
    .filter((v): v is number => v !== null);
  return values.length ? Math.max(...values) : null;
}

/** One point per session, oldest first. Sessions with no value are left out, never drawn as zero. */
export function metricSeries(sessions: Session[], exerciseId: string, metric: Metric, since = 0) {
  return sessions
    .filter((s) => s.startedAt >= since)
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((s) => {
      const values = s.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .map((e) => exerciseMetric(e, metric))
        .filter((v): v is number => v !== null);
      if (!values.length) return [];
      const value = metric === 'volume' ? values.reduce((a, b) => a + b, 0) : Math.max(...values);
      return [{ time: s.startedAt, value }];
    });
}

/** The latest earlier performance of the same exercise that has completed sets. */
export function previousExercise(sessions: Session[], exerciseId: string, before: number, excludeId?: string) {
  let best: { session: Session; exercise: SessionExercise } | null = null;
  for (const session of sessions) {
    if (session.id === excludeId || session.startedAt >= before) continue;
    if (best && session.startedAt <= best.session.startedAt) continue;
    const exercise = session.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done));
    if (exercise) best = { session, exercise };
  }
  return best?.exercise ?? null;
}

/** Lines sets up by position, with warm-ups matched only to warm-ups. */
export function matchPreviousSets(sets: WorkoutSet[], previous: SessionExercise | null): (WorkoutSet | null)[] {
  const done = previous?.sets.filter((s) => s.done) ?? [];
  const warm = done.filter((s) => s.type === 'warmup');
  const work = done.filter((s) => s.type !== 'warmup');
  let w = 0;
  let k = 0;
  return sets.map((s) => (s.type === 'warmup' ? warm[w++] : work[k++]) ?? null);
}

/**
 * What a blank field stands for when a set is ticked. Last time's numbers, unless the set before it
 * was loaded differently today, in which case today's load carries on.
 */
export function suggestedValues(sets: WorkoutSet[], previous: (WorkoutSet | null)[]) {
  const out: { loadKg: number | null; reps: number | null }[] = [];
  sets.forEach((s, i) => {
    const prev = previous[i] ?? null;
    let loadKg = prev?.loadKg ?? null;
    let reps = prev?.reps ?? null;
    let j = i - 1;
    while (j >= 0 && (sets[j]!.type === 'warmup') !== (s.type === 'warmup')) j--;
    const before = sets[j];
    if (before) {
      const load = before.loadKg ?? out[j]!.loadKg;
      const beforePrev = previous[j]?.loadKg ?? null;
      if (load !== null && (loadKg === null || load !== beforePrev)) loadKg = load;
      reps ??= before.reps;
    }
    out.push({ loadKg, reps });
  });
  return out;
}

export function workoutsThisWeek(sessions: Session[], now: number) {
  const from = startOfWeek(now);
  const to = addDays(from, 7);
  return sessions.filter((s) => s.startedAt >= from && s.startedAt < to);
}

/** The next scheduled routine in the coming week, skipping one already done today. */
export function nextRoutine(routines: Routine[], sessions: Session[], now: number) {
  const today = dayKey(now);
  const doneToday = new Set(sessions.filter((s) => dayKey(s.startedAt) === today).map((s) => s.routineId));
  for (let offset = 0; offset < 8; offset++) {
    const time = addDays(now, offset);
    const weekday = new Date(time).getDay();
    const routine = routines.find((r) => r.days.includes(weekday) && (offset > 0 || !doneToday.has(r.id)));
    if (routine) return { routine, time, offset };
  }
  return null;
}

/** The previous session of the same routine, or with the same name when it had no routine. */
export function comparableSession(sessions: Session[], current: Session) {
  return (
    sessions
      .filter((s) => s.id !== current.id && s.startedAt < current.startedAt)
      .filter((s) => (current.routineId ? s.routineId === current.routineId : !s.routineId && s.name === current.name))
      .sort(newestFirst)[0] ?? null
  );
}

export function sessionMuscles(s: Session): { muscle: Muscle; sets: number }[] {
  const counts = new Map<Muscle, number>();
  for (const e of s.exercises) {
    const n = countedSets(e).length;
    if (n) counts.set(e.primary, (counts.get(e.primary) ?? 0) + n);
  }
  return [...counts].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets);
}

/** Rough length: 45 seconds of work per set plus the planned rest. */
export const estimateMinutes = (r: Routine) =>
  Math.max(5, Math.round(r.exercises.reduce((sec, e) => sec + e.sets * (45 + e.restSec), 0) / 300) * 5);

export function restLeftMs(rest: { deadline: number; pausedLeftMs: number | null }, now: number) {
  return Math.max(0, rest.pausedLeftMs ?? rest.deadline - now);
}

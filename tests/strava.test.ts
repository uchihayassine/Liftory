import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EXERCISES } from '@/data/exercises';
import { STRAVA_EXERCISES } from '@/data/strava-exercises';
import { createBackup } from '@/lib/backup';
import { blankSet, db, getSettings, saveSettings, sessionEmpty, sessionFromRepeat, toSessionExercise } from '@/lib/db';
import { disconnectStrava, sendToStrava, stravaDescription, syncStrava, toStravaWorkout } from '@/lib/strava';
import type { Session } from '@/lib/types';
import { formatDistance, formatPace } from '@/lib/units';

const START = Date.parse('2026-12-01T17:00:00Z');
const DAY = 86_400_000;

function workout(): Session {
  const exercise = (id: string, sets: Parameters<typeof blankSet>[0][]) => ({
    ...toSessionExercise(EXERCISES.find((e) => e.id === id)!), notes: 'private', sets: sets.map((s) => blankSet({ done: true, ...s })),
  });
  return {
    ...sessionEmpty(), name: 'Push Day', notes: 'private', startedAt: START, finishedAt: START + 3_600_000, pausedMs: 600_000,
    exercises: [
      exercise('bb-bench', [{ loadKg: 60, reps: 10 }, { loadKg: 135 * 0.45359237, reps: 8 }, { loadKg: 70, reps: 5, done: false }]),
      exercise('db-bench', [{ loadKg: 20, reps: 12 }]),
      exercise('mc-assisted-pullup', [{ loadKg: 25, reps: 6 }]),
      { ...exercise('bw-pushup', [{ loadKg: null, reps: 15 }]), exerciseId: 'custom-1', name: 'My push-up' },
    ],
  };
}

const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })));

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveSettings({ stravaConnected: true });
});
afterEach(() => vi.unstubAllGlobals());

it('knows every built-in exercise and no others', () => {
  expect(Object.keys(STRAVA_EXERCISES).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
});

it('writes a workout the way Strava reads it', () => {
  expect(toStravaWorkout(workout())).toMatchObject({
    version: '1.0', start_time: '2026-12-01T17:00:00.000Z', elapsed_time: 3600, active_time: 3000,
    sets: [
      { exercise_type: 'BARBELL_BENCH_PRESS', repetitions: 10, weight: 60 },
      { exercise_type: 'BARBELL_BENCH_PRESS', repetitions: 8, weight: 61.23 },
      { exercise_type: 'DUMBBELL_BENCH_PRESS', repetitions: 12, weight: 20 },
      { exercise_type: 'MACHINE_ASSISTED_PULL_UP', repetitions: 6 },
      { exercise_type: 'CHEST_PRESS', repetitions: 15 },
    ],
  });
  expect(toStravaWorkout(workout()).sets[3]).not.toHaveProperty('weight');
});

it('describes the sets without the private notes', () => {
  const text = stravaDescription(workout(), 'kg');
  expect(text.split('\n')[0]).toBe('Barbell Bench Press: 60 kg × 10, 61.23 kg × 8');
  expect(text).toContain('My push-up: Bodyweight × 15');
  expect(text).not.toContain('private');
});

it('remembers where a workout went, in backups too, but not when it is repeated', async () => {
  const s = workout();
  await db.sessions.put(s);
  answer(200, { activityId: '99' });
  expect(await sendToStrava(s, 'kg')).toBeNull();
  expect((await createBackup(false)).sessions[0]!.stravaId).toBe('99');
  expect(sessionFromRepeat((await db.sessions.get(s.id))!)).not.toHaveProperty('stravaId');
});

it('leaves the workout unsent when Strava is slow or refuses it', async () => {
  const s = workout();
  await db.sessions.put(s);
  for (const [status, problem] of [[202, 'processing'], [422, 'refused'], [429, 'busy'], [502, 'strava']] as const) {
    answer(status, {});
    expect(await sendToStrava(s, 'kg')).toBe(problem);
  }
  expect(await db.sessions.get(s.id)).not.toHaveProperty('stravaId');
});

it('fetches runs and rides at most every 15 minutes, and keeps them no longer than 7 days', async () => {
  answer(200, [{ id: '1' }]);
  await syncStrava();
  await syncStrava();
  expect(fetch).toHaveBeenCalledTimes(1);
  await syncStrava(true);
  expect(fetch).toHaveBeenCalledTimes(2);

  await db.strava.update('activities', { fetchedAt: Date.now() - 8 * DAY });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  expect(await syncStrava()).toBe('offline');
  expect(await db.strava.count()).toBe(0);
});

it('removes what came from Strava when signed out or disconnected', async () => {
  await db.sessions.put({ ...workout(), stravaId: '99' });
  answer(200, [{ id: '1' }]);
  await syncStrava();
  answer(200, {});
  await disconnectStrava();
  expect([await db.strava.count(), (await getSettings()).stravaConnected]).toEqual([0, false]);
  expect((await db.sessions.toArray())[0]).not.toHaveProperty('stravaId');
});

it('shows distances and speeds with the chosen unit', () => {
  expect([formatDistance(10_000, 'kg'), formatDistance(10_000, 'lb')]).toEqual(['10 km', '6.2 mi']);
  expect(formatPace('run', 5000, 1560, 'kg')).toBe('5:12 /km');
  expect(formatPace('ride', 30_000, 3600, 'kg')).toBe('30 km/h');
  expect(formatPace('run', 0, 1560, 'kg')).toBeNull();
});

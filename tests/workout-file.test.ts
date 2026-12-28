import { Decoder, Encoder, Profile, Stream } from '@garmin/fitsdk';
import { beforeEach, expect, it } from 'vitest';
import { EXERCISES } from '@/data/exercises';
import { FIT_BY_MUSCLE, FIT_EXERCISES } from '@/data/fit-exercises';
import { measure, readActivity, saveActivity } from '@/lib/activity-file';
import { createBackup, parseBackup, restoreBackup } from '@/lib/backup';
import { blankSet, db, sessionEmpty, toSessionExercise } from '@/lib/db';
import type { Activity, Session } from '@/lib/types';
import { formatDistance, formatPace } from '@/lib/units';
import { workoutFile, workoutText } from '@/lib/workout-file';

const START = Date.parse('2026-12-01T17:00:00Z');

function workout(): Session {
  const exercise = (id: string, sets: Parameters<typeof blankSet>[0][]) => ({
    ...toSessionExercise(EXERCISES.find((e) => e.id === id)!), notes: 'private', sets: sets.map((s) => blankSet({ done: true, ...s })),
  });
  return {
    ...sessionEmpty(), name: 'Push Day', notes: 'private', startedAt: START, finishedAt: START + 3_600_000, pausedMs: 600_000,
    exercises: [
      exercise('bb-bench', [{ loadKg: 60, reps: 10 }, { loadKg: 60, reps: 10 }, { loadKg: 62.5, reps: 8 }, { loadKg: 70, reps: 5, done: false }]),
      exercise('mc-assisted-pullup', [{ loadKg: 25, reps: 6 }]),
      { ...exercise('bw-pushup', [{ loadKg: null, reps: 15 }]), exerciseId: 'custom-1', name: 'My push-up' },
    ],
  };
}

const run = (patch: Partial<Activity> = {}): Activity => ({
  id: 'activity-1', name: 'Morning Run', sport: 'run', startedAt: START, movingSec: 1560, meters: 5000, climbMeters: 32, updatedAt: 1, ...patch,
});

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

it('has a FIT name that exists for every built-in exercise and no others', () => {
  expect(Object.keys(FIT_EXERCISES).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  const types = Profile.types as unknown as Record<string, Record<number, string>>;
  for (const entry of [...Object.values(FIT_EXERCISES), ...Object.values(FIT_BY_MUSCLE)]) {
    const [category, name] = entry.split('/');
    expect(Object.values(types.exerciseCategory!)).toContain(category);
    if (name) expect([entry, Object.values(types[`${category}ExerciseName`]!)]).toEqual([entry, expect.arrayContaining([name])]);
  }
});

it('writes a workout as a FIT file with every completed set', async () => {
  const file = await workoutFile(workout(), 'kg');
  expect(file.name).toMatch(/^liftory-workout-2026-12-0\d\.fit$/);
  const decoder = new Decoder(Stream.fromArrayBuffer(await file.arrayBuffer()));
  expect(decoder.checkIntegrity()).toBe(true);
  const { messages, errors } = decoder.read();
  expect(errors).toEqual([]);
  expect(messages.setMesgs).toHaveLength(5);
  expect(messages.setMesgs![2]).toMatchObject({ setType: 'active', repetitions: 8, weight: 62.5, category: ['benchPress'], categorySubtype: [1] });
  expect(messages.setMesgs![3]).toMatchObject({ category: ['pullUp'], repetitions: 6 });
  expect(messages.setMesgs![3]!.weight ?? null).toBeNull();
  expect(messages.sessionMesgs![0]).toMatchObject({
    sport: 'training', subSport: 'strengthTraining', startTime: new Date(START), totalElapsedTime: 3600, totalTimerTime: 3000,
  });
  expect(messages.activityMesgs![0]).toMatchObject({ timestamp: new Date(START + 3_600_000), numSessions: 1 });
});

it('writes the sets as text, with equal sets together and no notes', () => {
  expect(workoutText(workout(), 'kg')).toBe(
    '2x10 Barbell Bench Press 60 kg\n1x8 Barbell Bench Press 62.5 kg\n1x6 Assisted Pull-Up\n1x15 My push-up',
  );
});

it('reads a ride from the FIT file of a watch or bike computer', async () => {
  const encoder = new Encoder();
  const start = new Date(START);
  encoder.onMesg(Profile.MesgNum.FILE_ID!, { type: 'activity', manufacturer: 'garmin', product: 1, timeCreated: start } as never);
  encoder.onMesg(Profile.MesgNum.SESSION!, {
    timestamp: start, startTime: start, sport: 'cycling', totalElapsedTime: 6000, totalTimerTime: 5400, totalDistance: 41_200, totalAscent: 310,
  } as never);
  const file = new File([encoder.close().slice()], 'Sunday_Ride.fit');
  expect(await readActivity(file)).toMatchObject({
    name: 'Sunday Ride', sport: 'ride', startedAt: START, movingSec: 5400, meters: 41_200, climbMeters: 310,
  });
});

it('measures distance, moving time and climbing', () => {
  const point = (sec: number, lat: number, height: number) => ({ time: START + sec * 1000, lat, lon: 10, height });
  // 0.001 degrees north is 111.2 m. The runner stands still for five minutes in the middle.
  const m = measure([point(0, 50, 100), point(30, 50.001, 101), point(330, 50.001, 101), point(360, 50.002, 112), point(390, 50.003, 90)]);
  expect(m.meters).toBeCloseTo(333.6, 0);
  expect([m.movingSec, m.climbMeters, m.startedAt]).toEqual([90, 12, START]);
});

it('replaces the same activity from another file, and keeps it in backups', async () => {
  expect(await saveActivity(run())).toBe(true);
  expect(await saveActivity(run({ id: 'activity-2', startedAt: START + 5000, meters: 5010 }))).toBe(false);
  expect(await db.activities.toArray()).toEqual([run({ startedAt: START + 5000, meters: 5010 })]);

  const file = JSON.stringify(await createBackup(false));
  await db.activities.clear();
  await restoreBackup(parseBackup(file));
  expect(await db.activities.count()).toBe(1);
  const old = JSON.parse(file);
  delete old.activities;
  expect(parseBackup(JSON.stringify(old)).activities).toEqual([]);
});

it('shows distances and speeds with the chosen unit', () => {
  expect([formatDistance(10_000, 'kg'), formatDistance(10_000, 'lb')]).toEqual(['10 km', '6.2 mi']);
  expect(formatPace('run', 5000, 1560, 'kg')).toBe('5:12 /km');
  expect(formatPace('ride', 30_000, 3600, 'kg')).toBe('30 km/h');
  expect(formatPace('run', 0, 1560, 'kg')).toBeNull();
});

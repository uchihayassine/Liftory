import { describe, expect, it } from 'vitest';
import * as calc from '@/lib/calc';
import { startOfWeek } from '@/lib/dates';
import { blankSet, toSessionExercise } from '@/lib/db';
import type { Routine, Session, SessionExercise, WorkoutSet } from '@/lib/types';
import { fromKg, loadInputText, parseDecimal, parseReps, toKg } from '@/lib/units';
import { EXERCISES } from '@/data/exercises';
import { PROGRAMS } from '@/data/templates';

const find = (id: string) => EXERCISES.find((e) => e.id === id)!;
const done = (loadKg: number | null, reps: number, type: WorkoutSet['type'] = 'working') =>
  blankSet({ loadKg, reps, type, done: true });
const lift = (id: string, sets: WorkoutSet[]): SessionExercise => ({ ...toSessionExercise(find(id)), sets });
const at = (iso: string) => new Date(iso).getTime();
const session = (startedAt: number, exercises: SessionExercise[], patch: Partial<Session> = {}): Session => ({
  id: String(startedAt), name: 'Push', routineId: null, startedAt, finishedAt: startedAt + 3_600_000,
  pausedMs: 0, pausedAt: null, notes: '', exercises, rest: null, updatedAt: 0, ...patch,
});

describe('volume', () => {
  it('matches the example in the brief', () => {
    expect(calc.exerciseVolume(lift('bb-bench', [done(62.5, 10), done(62.5, 9), done(62.5, 8)]))).toBe(1687.5);
  });
  it('leaves out warm-ups and unfinished sets but counts drop and failure sets', () => {
    const e = lift('bb-bench', [
      done(40, 10, 'warmup'), done(60, 10), done(40, 5, 'drop'), done(60, 1, 'failure'), blankSet({ loadKg: 60, reps: 8 }),
    ]);
    expect(calc.exerciseVolume(e)).toBe(600 + 200 + 60);
  });
  it('counts both hands for per-hand loads', () => {
    expect(calc.exerciseVolume(lift('db-bench', [done(20, 10)]))).toBe(400);
  });
  it('keeps bodyweight and assisted lifts out of volume and reports their reps', () => {
    const s = session(1, [lift('bw-pullup', [done(10, 8)]), lift('mc-assisted-dip', [done(20, 6)])]);
    expect(calc.sessionVolume(s)).toBe(0);
    expect(calc.unweightedReps(s)).toBe(14);
  });
});

describe('estimated 1RM', () => {
  it('uses the actual single, Epley for 2 to 10 reps, and nothing above', () => {
    expect(calc.estimate1RM(100, 1)).toBe(100);
    expect(calc.estimate1RM(60, 10)).toBeCloseTo(80);
    expect(calc.estimate1RM(60, 11)).toBeNull();
    expect(calc.estimate1RM(0, 5)).toBeNull();
  });
});

describe('units', () => {
  it('round-trips pounds without drift', () => {
    expect(loadInputText(toKg(135, 'lb'), 'lb')).toBe('135');
    expect(fromKg(toKg(137.5, 'lb'), 'lb')).toBeCloseTo(137.5, 10);
  });
  it('reads decimals with a point or a comma and rejects the rest', () => {
    expect(parseDecimal('62,5')).toBe(62.5);
    expect(parseDecimal('62.5')).toBe(62.5);
    expect(parseDecimal('0')).toBe(0);
    for (const bad of ['', '-5', 'abc', '1e9', '99999', '.']) expect(parseDecimal(bad)).toBeNull();
    for (const bad of ['', '0', '8.5', '-1']) expect(parseReps(bad)).toBeNull();
    expect(parseReps('8')).toBe(8);
  });
});

describe('previous performance', () => {
  const older = session(100, [lift('bb-bench', [done(55, 10)])]);
  const last = session(200, [lift('bb-bench', [done(20, 10, 'warmup'), done(60, 10), done(60, 8)])]);
  const sessions = [older, last, session(300, [lift('db-bench', [done(20, 10)])])];

  it('finds the latest earlier session of that exact exercise', () => {
    expect(calc.previousExercise(sessions, 'bb-bench', 999)).toBe(last.exercises[0]);
    expect(calc.previousExercise(sessions, 'bb-bench', 200)).toBe(older.exercises[0]);
    expect(calc.previousExercise(sessions, 'bb-row', 999)).toBeNull();
  });
  it('matches warm-ups to warm-ups and leaves extra sets empty', () => {
    const sets = [blankSet(), blankSet({ type: 'warmup' }), blankSet(), blankSet()];
    expect(calc.matchPreviousSets(sets, last.exercises[0]!).map((s) => s?.loadKg ?? null)).toEqual([60, 20, 60, null]);
  });
  it('suggests last time, or carries on a load changed today', () => {
    const prev = [done(60, 10), done(70, 8), done(80, 6)];
    const loads = (sets: WorkoutSet[]) => calc.suggestedValues(sets, prev).map((v) => v.loadKg);
    expect(loads([blankSet(), blankSet(), blankSet()])).toEqual([60, 70, 80]);
    expect(loads([done(60, 10), blankSet(), blankSet()])).toEqual([60, 70, 80]);
    expect(loads([done(62.5, 10), blankSet(), blankSet()])).toEqual([60, 62.5, 62.5]);
  });
  it('carries on with today when there is no history', () => {
    expect(calc.suggestedValues([done(40, 12), blankSet()], [null, null])[1]).toEqual({ loadKg: 40, reps: 12 });
  });
});

describe('schedule and time', () => {
  const routine = (id: string, days: number[]) => ({ id, days, exercises: [] }) as unknown as Routine;
  const wednesday = at('2026-12-23T18:00:00');

  it('starts weeks on Monday', () => {
    expect(startOfWeek(at('2026-12-27T23:00:00'))).toBe(at('2026-12-21T00:00:00'));
    expect(startOfWeek(at('2026-12-21T00:00:00'))).toBe(at('2026-12-21T00:00:00'));
    const list = [session(at('2026-12-20T10:00:00'), []), session(at('2026-12-21T10:00:00'), [])];
    expect(calc.workoutsThisWeek(list, wednesday)).toHaveLength(1);
  });
  it('offers the next scheduled routine and skips one done today', () => {
    const routines = [routine('a', [3]), routine('b', [5])];
    expect(calc.nextRoutine(routines, [], wednesday)?.routine.id).toBe('a');
    const doneToday = [session(wednesday - 1000, [], { routineId: 'a' })];
    expect(calc.nextRoutine(routines, doneToday, wednesday)).toMatchObject({ routine: { id: 'b' }, offset: 2 });
    expect(calc.nextRoutine([routine('c', [])], [], wednesday)).toBeNull();
  });
  it('leaves pauses out of active time', () => {
    const s = session(0, [], { finishedAt: null, pausedMs: 10_000 });
    expect(calc.activeMs(s, 60_000)).toBe(50_000);
    expect(calc.activeMs({ ...s, pausedAt: 30_000 }, 60_000)).toBe(20_000);
  });
  it('counts rest from the saved deadline', () => {
    expect(calc.restLeftMs({ deadline: 90_000, pausedLeftMs: null }, 30_000)).toBe(60_000);
    expect(calc.restLeftMs({ deadline: 90_000, pausedLeftMs: 5_000 }, 80_000)).toBe(5_000);
    expect(calc.restLeftMs({ deadline: 90_000, pausedLeftMs: null }, 99_000)).toBe(0);
  });
});

describe('charts', () => {
  it('orders points by date and leaves out unknown values', () => {
    const list = [
      session(200, [lift('bb-bench', [done(62.5, 12)])]),
      session(100, [lift('bb-bench', [done(60, 10)])]),
    ];
    expect(calc.metricSeries(list, 'bb-bench', 'load').map((p) => p.value)).toEqual([60, 62.5]);
    expect(calc.metricSeries(list, 'bb-bench', 'e1rm')).toHaveLength(1);
  });
});

describe('built-in data', () => {
  it('has 100+ complete exercises with unique ids', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    expect(new Set(EXERCISES.map((e) => e.name)).size).toBe(EXERCISES.length);
    for (const e of EXERCISES) {
      expect(e.instructions && e.mistakes, e.name).toBeTruthy();
      expect(e.secondary, e.name).not.toContain(e.primary);
    }
  });
  it('only uses known exercises in templates', () => {
    for (const p of PROGRAMS) for (const d of p.days) for (const [id] of d.lines) expect(find(id), id).toBeDefined();
  });
});

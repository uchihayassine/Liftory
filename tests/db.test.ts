import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup, parseBackup, restoreBackup } from '@/lib/backup';
import * as store from '@/lib/db';
import { EXERCISES } from '@/data/exercises';
import { PROGRAMS, routinesFromProgram } from '@/data/templates';

const { db } = store;
const find = (id: string) => EXERCISES.find((e) => e.id === id);
const clear = () => Promise.all(db.tables.map((t) => t.clear()));
beforeEach(clear);

async function startPush() {
  const routine = routinesFromProgram(PROGRAMS[0]!)[0]!;
  await db.routines.put(routine);
  await store.startSession(store.sessionFromRoutine(routine, find));
  return routine;
}
const logFirstSet = (loadKg = 60, reps = 10) =>
  store.editActive((s) => Object.assign(s.exercises[0]!.sets[0]!, { loadKg, reps, done: true }));

describe('active workout', () => {
  it('allows only one at a time', async () => {
    await startPush();
    expect(await store.startSession(store.sessionEmpty())).toBe(false);
    expect((await store.getActive())?.name).toBe('Push');
  });
  it('keeps every one of many overlapping edits', async () => {
    await startPush();
    await Promise.all(Array.from({ length: 20 }, () => store.editActive((s) => { s.notes += 'x'; })));
    expect((await store.getActive())?.notes).toHaveLength(20);
  });
  it('saves once when finished twice at the same moment', async () => {
    await startPush();
    await logFirstSet();
    const ids = await Promise.all([store.finishActive(), store.finishActive()]);
    expect(ids.filter(Boolean)).toHaveLength(1);
    expect(await db.sessions.count()).toBe(1);
    expect(await store.getActive()).toBeNull();
  });
  it('drops unfinished sets on finish and refuses an empty workout', async () => {
    await startPush();
    expect(await store.finishActive()).toBeNull();
    expect(await store.getActive()).not.toBeNull();
    await logFirstSet();
    const saved = await db.sessions.get((await store.finishActive())!);
    expect(saved?.exercises).toHaveLength(1);
    expect(saved?.exercises[0]?.sets).toHaveLength(1);
  });
  it('repeats without touching the original, and survives routine edits', async () => {
    const routine = await startPush();
    await logFirstSet();
    const id = (await store.finishActive())!;
    const original = await db.sessions.get(id);
    await store.startSession(store.sessionFromRepeat(original!));
    await logFirstSet(62.5);
    await db.routines.put({ ...routine, name: 'Changed', exercises: [] });
    expect(await db.sessions.get(id)).toEqual(original);
    expect((await store.getActive())?.exercises[0]?.sets[0]?.loadKg).toBe(62.5);
  });
});

describe('backup', () => {
  async function fill() {
    await startPush();
    await logFirstSet();
    await store.finishActive();
    await store.startSession(store.sessionEmpty());
    await db.bodyWeights.put({ id: '2026-12-27', kg: 75.5, updatedAt: 1 });
    await db.exercises.put({ ...EXERCISES[0]!, id: 'mine', custom: true, updatedAt: 1 });
    await db.photos.put({ id: 'p', blob: new Blob(['abc'], { type: 'image/jpeg' }), order: 0, x: 50, y: 40 });
    await store.saveSettings({ onboarded: true, name: 'Sam', unit: 'lb' });
  }
  it('restores everything on an empty device, and only once', async () => {
    await fill();
    const json = JSON.stringify(await createBackup(true));
    const before = await db.sessions.toArray();
    await clear();
    const counts = await restoreBackup(parseBackup(json));
    expect(counts).toEqual({ workouts: 1, routines: 1, exercises: 1, bodyWeights: 1, meals: 0, photos: 1 });
    expect(await db.sessions.toArray()).toEqual(before);
    expect(await store.getActive()).not.toBeNull();
    expect(await store.getSettings()).toMatchObject({ name: 'Sam', unit: 'lb', onboarded: true });
    expect(await restoreBackup(parseBackup(json))).toEqual({ workouts: 0, routines: 0, exercises: 0, bodyWeights: 0, meals: 0, photos: 0 });
  });
  it('keeps the newer version of an edited workout', async () => {
    await fill();
    const b = await createBackup(false);
    const id = b.sessions[0]!.id;
    await db.sessions.update(id, { notes: 'newer', updatedAt: Date.now() + 1000 });
    await restoreBackup(b);
    expect((await db.sessions.get(id))?.notes).toBe('newer');
  });
  it('rejects other files and damaged backups', async () => {
    expect(() => parseBackup('nope')).toThrow('not a Liftory backup');
    expect(() => parseBackup('{"a":1}')).toThrow('not a Liftory backup');
    expect(() => parseBackup('{"app":"liftory","version":1}')).toThrow('Nothing was changed');
  });
});

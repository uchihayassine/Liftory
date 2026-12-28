import { beforeEach, expect, it } from 'vitest';
import { createBackup, parseBackup, restoreBackup } from '@/lib/backup';
import { db, saveSettings } from '@/lib/db';
import { mealKcal, mealsOn, saveMeal, timeOn } from '@/lib/meals';

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())));

const item = (kcal: number) => ({ id: `i${kcal}`, name: 'Food', grams: null, kcal });
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

it('counts a meal for the local day it was eaten', async () => {
  await saveMeal({ name: 'Late', at: at(27, 23, 59), items: [item(300)] });
  await saveMeal({ name: 'Midnight', at: at(28, 0), items: [item(200)] });
  await saveMeal({ name: 'Lunch', at: at(28, 13), items: [item(500), item(150)] });
  const day = await mealsOn('2026-12-28');
  expect(day.map((m) => m.name)).toEqual(['Midnight', 'Lunch']);
  expect(mealKcal(day.flatMap((m) => m.items))).toBe(850);
});

it('puts a meal added later on the chosen day', () => {
  expect(timeOn('2026-12-20', new Date(2026, 11, 28, 19, 30))).toBe(at(20, 19, 30));
});

it('is part of backups, without the photo code', async () => {
  await saveMeal({ id: 'm', name: 'Lunch', at: at(28, 13), items: [item(500)] });
  await saveSettings({ onboarded: true, kcalGoal: 2400, mealCode: 'very-secret-code' });
  const json = JSON.stringify(await createBackup(false));
  expect(json).not.toContain('very-secret-code');
  await Promise.all(db.tables.map((t) => t.clear()));
  expect((await restoreBackup(parseBackup(json))).meals).toBe(1);
  expect((await db.meals.get('m'))?.items[0]?.kcal).toBe(500);
  expect((await db.settings.get('me'))?.kcalGoal).toBe(2400);
});

it('still reads backups from before meals', async () => {
  const old = JSON.parse(JSON.stringify(await createBackup(false)));
  delete old.meals;
  delete old.settings.kcalGoal;
  expect(parseBackup(JSON.stringify(old))).toMatchObject({ meals: [], settings: { kcalGoal: null } });
});

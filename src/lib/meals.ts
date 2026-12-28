import { useLiveQuery } from 'dexie-react-hooks';
import { getLanguage } from '@/i18n';
import { addDays, dayKeyToTime } from './dates';
import { db, newId } from './db';
import { shrink } from './photos';
import type { Meal, MealItem } from './types';

export const mealKcal = (items: Pick<MealItem, 'kcal'>[]) => items.reduce((sum, i) => sum + i.kcal, 0);

function dayBounds(day: string): [number, number] {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const noon = dayKeyToTime(day);
  return [midnight(noon), midnight(addDays(noon, 1))];
}

export const mealsOn = (day: string) => db.meals.where('at').between(...dayBounds(day), true, false).sortBy('at');

/** The meals of one local calendar day, in order. Undefined while loading. */
export const useMeals = (day: string) => useLiveQuery(() => mealsOn(day), [day]);

/** The current time of day, on the given day. */
export function timeOn(day: string, now = new Date()) {
  const time = new Date(dayKeyToTime(day));
  time.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
  return time.getTime();
}

export const saveMeal = (meal: Omit<Meal, 'id' | 'updatedAt'> & { id?: string }) =>
  db.meals.put({ ...meal, id: meal.id ?? newId(), updatedAt: Date.now() });

export type MealProblem = 'offline' | 'code' | 'not-set-up' | 'limit' | 'no-food' | 'unreadable' | 'failed';
export class MealError extends Error {
  constructor(readonly code: MealProblem) {
    super(code);
  }
}
const FROM_SERVER: readonly string[] = ['code', 'not-set-up', 'limit', 'no-food'] satisfies MealProblem[];

/** Large enough to recognize food, small enough for a slow connection. */
const PHOTO_SIDE = 1024;

export interface ReadMeal { name: string; items: Omit<MealItem, 'id'>[] }

/** Sends the photo to the server part, which has Gemini estimate it. The photo is not kept. */
export async function readMealPhoto(file: File, code: string): Promise<ReadMeal> {
  const blob = await shrink(file, PHOTO_SIDE).catch(() => {
    throw new MealError('unreadable');
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));

  const response = await fetch('/api/meal/', {
    method: 'POST',
    // A header can only hold plain letters, and a code may be Arabic.
    headers: { 'Content-Type': 'application/json', 'X-Meal-Code': encodeURIComponent(code) },
    body: JSON.stringify({ photo: btoa(binary), language: getLanguage() }),
  }).catch(() => {
    throw new MealError('offline');
  });
  const data = (await response.json().catch(() => null)) as (ReadMeal & { error?: string }) | null;
  if (response.ok && data?.items) return data;
  throw new MealError(FROM_SERVER.includes(data?.error ?? '') ? (data!.error as MealProblem) : 'failed');
}

import type { Table } from 'dexie';
import { z } from 'zod';
import { t } from '@/i18n';
import { db, getSettings, saveSettings } from './db';
import { EQUIPMENT, KINDS, MUSCLES, SET_TYPES } from './types';
import type { Photo } from './types';

const id = z.string().min(1).max(100);
const text = z.string().max(5000);
const time = z.number().finite();
const count = z.number().int().min(0).max(100_000);
const muscle = z.enum(MUSCLES);
const equipment = z.enum(EQUIPMENT);
const kind = z.enum(KINDS);

const exercise = z.object({
  id, name: text, primary: muscle, secondary: z.array(muscle), equipment, kind, perHand: z.boolean(),
  instructions: text, mistakes: text, custom: z.boolean().optional(), archived: z.boolean().optional(),
  updatedAt: time.optional(),
});
const routine = z.object({
  id, name: text, notes: text, days: z.array(z.number().int().min(0).max(6)), createdAt: time, updatedAt: time,
  exercises: z.array(z.object({
    id, exerciseId: id, sets: count, repMin: count, repMax: count, restSec: count, notes: text,
  })),
});
const session = z.object({
  id, name: text, routineId: id.nullable(), startedAt: time, finishedAt: time.nullable(), pausedMs: time,
  pausedAt: time.nullable(), notes: text, updatedAt: time,
  rest: z.object({ deadline: time, totalSec: time, pausedLeftMs: time.nullable() }).nullable(),
  exercises: z.array(z.object({
    id, exerciseId: id, name: text, primary: muscle, equipment, kind, perHand: z.boolean(),
    restSec: count.nullable(), target: z.object({ repMin: count, repMax: count }).nullable(), notes: text,
    sets: z.array(z.object({
      id, type: z.enum(SET_TYPES), loadKg: z.number().min(0).max(5000).nullable(), reps: count.nullable(),
      rpe: z.number().min(0).max(10).nullable(), done: z.boolean(),
    })),
  })),
});
const settings = z.object({
  name: text, unit: z.enum(['kg', 'lb']), weeklyTarget: z.number().int().min(1).max(7),
  restSec: z.number().int().min(5).max(3600), autoRest: z.boolean(), sound: z.boolean(), vibration: z.boolean(),
  photoOverlay: z.number().min(0).max(80), photoMotion: z.boolean(), photoMono: z.boolean().default(false),
  kcalGoal: count.positive().nullable().default(null),
});

const meal = z.object({
  id, name: text, at: time, updatedAt: time,
  items: z.array(z.object({ id, name: text, grams: count.nullable(), kcal: count })),
});

const backup = z.object({
  app: z.literal('liftory'),
  version: z.literal(1),
  exportedAt: time,
  settings,
  customExercises: z.array(exercise),
  routines: z.array(routine),
  sessions: z.array(session),
  activeWorkout: session.nullable(),
  bodyWeights: z.array(z.object({
    id: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kg: z.number().positive().max(1000), updatedAt: time,
  })),
  // Missing in backups from before meals could be logged.
  meals: z.array(meal).default([]),
  photos: z.array(z.object({
    id, order: z.number(), x: z.number().min(0).max(100), y: z.number().min(0).max(100),
    data: z.string().startsWith('data:image/'),
  })).optional(),
});
export type Backup = z.infer<typeof backup>;

async function blobToDataUrl(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(binary)}`;
}

function dataUrlToBlob(url: string) {
  const [head = '', body = ''] = url.split(',');
  const type = /^data:(image\/[\w.+-]+);base64$/.exec(head)?.[1];
  if (!type) throw new BackupError(t('One of the photos in this file is damaged.'));
  return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type });
}

export class BackupError extends Error {}

export async function createBackup(includePhotos: boolean): Promise<Backup> {
  const [prefs, customExercises, routines, sessions, active, bodyWeights, meals, photos] = await Promise.all([
    getSettings(), db.exercises.toArray(), db.routines.toArray(), db.sessions.orderBy('startedAt').toArray(),
    db.active.get('active'), db.bodyWeights.toArray(), db.meals.orderBy('at').toArray(),
    includePhotos ? db.photos.toArray() : [],
  ]);
  return {
    app: 'liftory',
    version: 1,
    exportedAt: Date.now(),
    settings: settings.parse(prefs),
    customExercises,
    routines,
    sessions,
    activeWorkout: active?.session ?? null,
    bodyWeights,
    meals,
    ...(includePhotos && {
      photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data: await blobToDataUrl(blob) }))),
    }),
  };
}

export function parseBackup(json: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError(t('This file is not a Liftory backup.'));
  }
  const result = backup.safeParse(raw);
  if (result.success) return result.data;
  const isOurs = typeof raw === 'object' && raw !== null && 'app' in raw && raw.app === 'liftory';
  throw new BackupError(
    isOurs
      ? t('This Liftory backup is damaged or comes from a newer version. Nothing was changed.')
      : t('This file is not a Liftory backup.'),
  );
}

/**
 * Adds what is missing and keeps the newer version of what exists on both sides. Nothing on the
 * device is removed, and restoring the same file twice changes nothing. All or nothing.
 */
export async function restoreBackup(b: Backup) {
  const photos: Photo[] = (b.photos ?? []).map(({ data, ...p }) => ({ ...p, blob: dataUrlToBlob(data) }));

  return db.transaction('rw', db.tables, async () => {
    const newer = async <T extends { id: string; updatedAt?: number }>(
      table: Table<T, string>,
      rows: T[],
    ) => {
      const existing = await table.bulkGet(rows.map((r) => r.id));
      const changed = rows.filter((r, i) => !existing[i] || (r.updatedAt ?? 0) > (existing[i].updatedAt ?? 0));
      await table.bulkPut(changed);
      return changed.length;
    };

    const counts = {
      workouts: await newer(db.sessions, b.sessions),
      routines: await newer(db.routines, b.routines),
      exercises: await newer(db.exercises, b.customExercises),
      bodyWeights: await newer(db.bodyWeights, b.bodyWeights),
      meals: await newer(db.meals, b.meals),
      photos: 0,
    };

    const known = new Set(await db.photos.toCollection().primaryKeys());
    const added = photos.filter((p) => !known.has(p.id));
    await db.photos.bulkPut(added);
    counts.photos = added.length;

    const { activeWorkout } = b;
    if (activeWorkout && !(await db.active.get('active')) && !(await db.sessions.get(activeWorkout.id))) {
      await db.active.add({ key: 'active', session: activeWorkout });
    }
    if (!(await getSettings()).onboarded) await saveSettings({ ...b.settings, onboarded: true });
    return counts;
  });
}

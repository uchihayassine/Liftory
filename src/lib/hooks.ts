'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'next/navigation';
import { createContext, use, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { EXERCISES } from '@/data/exercises';
import { newestFirst } from './calc';
import { db, getActive, getSettings } from './db';
import type { BodyWeight, Exercise, Photo, Routine, Session, Settings, StravaActivity } from './types';

export interface AppData {
  settings: Settings;
  hasPhotos: boolean;
  /** Finished workouts, newest first. */
  sessions: Session[];
  routines: Routine[];
  /** Built-in and custom exercises that can be picked. */
  exercises: Exercise[];
  /** Also finds deleted custom exercises, which old workouts still refer to. */
  findExercise: (id: string) => Exercise | undefined;
  /** Oldest first. */
  bodyWeights: BodyWeight[];
}

export const AppDataContext = createContext<AppData | null>(null);

export function useAppData() {
  const data = use(AppDataContext);
  if (!data) throw new Error('useAppData needs the app shell');
  return data;
}

/** Undefined until everything has loaded. */
export function useLoadAppData(): AppData | undefined {
  const settings = useLiveQuery(getSettings);
  const sessions = useLiveQuery(async () => (await db.sessions.toArray()).sort(newestFirst));
  const routines = useLiveQuery(async () => (await db.routines.toArray()).sort((a, b) => a.createdAt - b.createdAt));
  const custom = useLiveQuery(() => db.exercises.toArray());
  const photoCount = useLiveQuery(() => db.photos.count());
  const bodyWeights = useLiveQuery(() => db.bodyWeights.orderBy('id').toArray());

  return useMemo(() => {
    if (!settings || !sessions || !routines || !custom || !bodyWeights || photoCount === undefined) return undefined;
    const all = [...EXERCISES, ...custom];
    const byId = new Map(all.map((e) => [e.id, e]));
    return {
      settings,
      hasPhotos: photoCount > 0,
      sessions,
      routines,
      bodyWeights,
      exercises: all.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name)),
      findExercise: (id: string) => byId.get(id),
    };
  }, [settings, sessions, routines, custom, bodyWeights, photoCount]);
}

/** Runs and rides from Strava, newest first. Empty when not connected. */
export const useStravaActivities = (): StravaActivity[] =>
  useLiveQuery(async () => (await db.strava.get('activities'))?.activities.sort((a, b) => b.startedAt - a.startedAt)) ?? [];

/** Undefined while loading, null when no workout is in progress. */
export const useActive = () => useLiveQuery(getActive);

/** Photos with displayable URLs. */
export function usePhotos() {
  const photos = useLiveQuery(() => db.photos.orderBy('order').toArray());
  const [urls, setUrls] = useState<(Photo & { url: string })[]>([]);
  useEffect(() => {
    if (!photos) return;
    const made = photos.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
    // Object URLs are an outside resource with a lifetime, so they belong in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrls(made);
    return () => made.forEach((p) => URL.revokeObjectURL(p.url));
  }, [photos]);
  return urls;
}

/** The current time, refreshed on an interval and as soon as the app returns to the foreground. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs]);
  return now;
}

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (l) => {
      const media = matchMedia(query);
      media.addEventListener('change', l);
      return () => media.removeEventListener('change', l);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

export function usePageVisible() {
  return useSyncExternalStore(
    (l) => {
      document.addEventListener('visibilitychange', l);
      return () => document.removeEventListener('visibilitychange', l);
    },
    () => !document.hidden,
    () => true,
  );
}

export const useParam = (name: string) => useSearchParams().get(name);

/** iPhone and iPad browsers, where a site must be on the Home Screen to keep its data reliably. */
export function useNeedsInstall() {
  const standalone = useMediaQuery('(display-mode: standalone)');
  const ios =
    typeof navigator !== 'undefined' &&
    (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1));
  return ios && !standalone;
}

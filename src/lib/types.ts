export type Unit = 'kg' | 'lb';

export const MUSCLES = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Traps',
  'Abs', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Full body',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = [
  'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Smith machine', 'Kettlebell',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/**
 * How the load of a set is read:
 * weighted   = the weight lifted
 * bodyweight = optional weight added to the body
 * assisted   = help taken off the body, so less is harder
 */
export const KINDS = ['weighted', 'bodyweight', 'assisted'] as const;
export type Kind = (typeof KINDS)[number];

export interface Exercise {
  id: string;
  name: string;
  primary: Muscle;
  secondary: Muscle[];
  equipment: Equipment;
  kind: Kind;
  /** The load is logged for one hand; volume counts both. */
  perHand: boolean;
  instructions: string;
  mistakes: string;
  custom?: boolean;
  archived?: boolean;
  updatedAt?: number;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number;
  notes: string;
}

export interface Routine {
  id: string;
  name: string;
  notes: string;
  /** Scheduled weekdays, 0 = Sunday, as in Date.getDay(). */
  days: number[];
  exercises: RoutineExercise[];
  createdAt: number;
  updatedAt: number;
}

export const SET_TYPES = ['working', 'warmup', 'drop', 'failure'] as const;
export type SetType = (typeof SET_TYPES)[number];

export interface WorkoutSet {
  id: string;
  type: SetType;
  /** Always kilograms, at full precision. Units are converted only for display and input. */
  loadKg: number | null;
  reps: number | null;
  rpe: number | null;
  done: boolean;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  /** Copied from the exercise when added, so later edits never rewrite history. */
  name: string;
  primary: Muscle;
  equipment: Equipment;
  kind: Kind;
  perHand: boolean;
  restSec: number | null;
  target: { repMin: number; repMax: number } | null;
  notes: string;
  sets: WorkoutSet[];
}

export interface RestTimer {
  /** Wall-clock time the rest ends, so the countdown survives backgrounding and reloads. */
  deadline: number;
  totalSec: number;
  /** Set while the countdown is paused. */
  pausedLeftMs: number | null;
}

export interface Session {
  id: string;
  name: string;
  routineId: string | null;
  startedAt: number;
  finishedAt: number | null;
  pausedMs: number;
  pausedAt: number | null;
  notes: string;
  exercises: SessionExercise[];
  rest: RestTimer | null;
  updatedAt: number;
}

export interface BodyWeight {
  /** Local calendar day, YYYY-MM-DD. One entry per day. */
  id: string;
  kg: number;
  updatedAt: number;
}

export interface MealItem {
  id: string;
  name: string;
  /** Null when only the calories are known. */
  grams: number | null;
  kcal: number;
}

export interface Meal {
  id: string;
  name: string;
  /** When it was eaten. Its local calendar day is the day it counts for. */
  at: number;
  items: MealItem[];
  updatedAt: number;
}

export interface Photo {
  id: string;
  blob: Blob;
  order: number;
  /** Focus point in percent, used as object-position. */
  x: number;
  y: number;
}

export interface Settings {
  id: 'me';
  onboarded: boolean;
  name: string;
  unit: Unit;
  weeklyTarget: number;
  restSec: number;
  autoRest: boolean;
  sound: boolean;
  vibration: boolean;
  /** Darkness of the overlay on photos, 0 to 80 percent. */
  photoOverlay: number;
  /** False shows a still photo. */
  photoMotion: boolean;
  /** Shows photos in black and white. */
  photoMono: boolean;
  lastExportAt: number | null;
  /** Calories per day to aim for, or null for none. */
  kcalGoal: number | null;
  /** Lets this device have meal photos read. Left out of backups, like a password. */
  mealCode: string;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'me',
  onboarded: false,
  name: '',
  unit: 'kg',
  weeklyTarget: 3,
  restSec: 90,
  autoRest: true,
  sound: true,
  vibration: true,
  photoOverlay: 10,
  photoMotion: true,
  photoMono: false,
  lastExportAt: null,
  kcalGoal: null,
  mealCode: '',
};

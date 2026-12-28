import { useSyncExternalStore } from 'react';
import { COUNTS_TN, TN } from './tn';

export type Language = 'en' | 'tn';
/** Every text of the app, written in English. One without a translation in tn.ts does not compile. */
export type Text = keyof typeof TN;

const STORAGE_KEY = 'liftory-language';
/** Marks around a piece of text that keep "60 kg × 10" in that order inside a right-to-left sentence. */
const [ISOLATE, END] = ['\u2068', '\u2069'];

const COUNTS_EN = {
  exercise: ['{n} exercise', '{n} exercises'],
  set: ['{n} set', '{n} sets'],
  'completed set': ['{n} completed set', '{n} completed sets'],
  'set not ticked': ['{n} set is not ticked', '{n} sets are not ticked'],
  routine: ['{n} routine', '{n} routines'],
  workout: ['{n} workout', '{n} workouts'],
  'body weight': ['{n} body weight', '{n} body weights'],
  activity: ['{n} activity', '{n} activities'],
} as const;
export type Countable = keyof typeof COUNTS_EN;

let language: Language = 'en';
const listeners = new Set<() => void>();

export const getLanguage = () => language;
export const direction = () => (language === 'tn' ? 'rtl' : 'ltr');
/** The locale for dates, and for the page itself so screen readers pick the right voice. */
export const locale = () => (language === 'tn' ? 'ar-TN' : 'en-GB');

function show(next: Language) {
  language = next;
  document.documentElement.lang = next === 'tn' ? 'ar-TN' : 'en';
  document.documentElement.dir = direction();
  listeners.forEach((l) => l());
}

/** Reads the saved choice. Runs after the first render, because the exported pages are in English. */
export function loadLanguage() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'tn') show('tn');
  } catch {
    // Storage is blocked. English is shown.
  }
}

export function setLanguage(next: Language) {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice lasts until the app is closed.
  }
  show(next);
}

export const useLanguage = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getLanguage,
    () => 'en' as const,
  );

/** Keeps names, numbers and units in one piece, in their own reading direction. */
export const isolate = (text: string) => (language === 'tn' ? ISOLATE + text + END : text);

type Values = Record<string, string | number>;
const fill = (text: string, values: Values) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name] ?? '';
    return typeof value === 'number' ? String(value) : isolate(value);
  });

/** The text in the chosen language, with {placeholders} filled in. */
export const t = (text: Text, values: Values = {}) => fill(language === 'tn' ? TN[text] : text, values);

/** "1 set", "3 sets". Tunisian uses the plural from 2 to 10 and the singular again from 11 up. */
export function count(n: number, what: Countable) {
  if (language === 'en') return fill(COUNTS_EN[what][n === 1 ? 0 : 1], { n });
  return fill(COUNTS_TN[what][n >= 2 && n <= 10 ? 1 : 0], { n });
}

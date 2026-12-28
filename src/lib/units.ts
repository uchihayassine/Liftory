import { isolate } from '@/i18n';
import type { Unit } from './types';

const KG_PER_LB = 0.45359237;

export const toKg = (value: number, unit: Unit) => (unit === 'kg' ? value : value * KG_PER_LB);
export const fromKg = (kg: number, unit: Unit) => (unit === 'kg' ? kg : kg / KG_PER_LB);

/** Rounds for display only, never before saving. */
export function formatNumber(value: number, maxDecimals = 2) {
  return value.toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
}

export function formatLoad(kg: number, unit: Unit, maxDecimals = 2) {
  return formatNumber(fromKg(kg, unit), maxDecimals);
}

/** "62.5 kg" */
export const withUnit = (kg: number, unit: Unit, maxDecimals = 2) => isolate(`${formatLoad(kg, unit, maxDecimals)} ${unit}`);

/** Short totals for tight spaces: "9.4 t" from 1,000 kg up, or "20.7K lb". */
export function formatTotal(kg: number, unit: Unit) {
  if (unit === 'kg') return isolate(kg >= 1000 ? `${formatNumber(kg / 1000, 1)} t` : `${formatNumber(kg, 0)} kg`);
  return isolate(`${fromKg(kg, unit).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })} lb`);
}

const METERS_PER_MILE = 1609.344;
const perUnit = (unit: Unit) => (unit === 'kg' ? 1000 : METERS_PER_MILE);

/** Kilometers go with kg, miles with lb. */
export const formatDistance = (meters: number, unit: Unit) =>
  isolate(`${formatNumber(meters / perUnit(unit), 1)} ${unit === 'kg' ? 'km' : 'mi'}`);

/** "5:12 /km" for a run, "24.6 km/h" for a ride. Null without a distance. */
export function formatPace(sport: 'run' | 'ride', meters: number, seconds: number, unit: Unit) {
  if (meters <= 0 || seconds <= 0) return null;
  const distance = meters / perUnit(unit);
  if (sport === 'ride') return isolate(`${formatNumber(distance / (seconds / 3600), 1)} ${unit === 'kg' ? 'km/h' : 'mph'}`);
  const pace = Math.round(seconds / distance);
  return isolate(`${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')} /${unit === 'kg' ? 'km' : 'mi'}`);
}

/** Text for an input field: no thousands separators. */
export function loadInputText(kg: number | null, unit: Unit) {
  return kg === null ? '' : String(Math.round(fromKg(kg, unit) * 100) / 100);
}

/** Arabic keyboards can type ٦٢٫٥ for 62.5. */
export const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('٫', '.');

/** Accepts "62.5" and "62,5". Returns null for anything that is not a plain positive number or zero. */
export function parseDecimal(text: string): number | null {
  const clean = latinDigits(text).trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value <= 5000 ? value : null;
}

export function parseReps(text: string): number | null {
  const clean = latinDigits(text).trim();
  if (!/^\d{1,4}$/.test(clean)) return null;
  const value = Number(clean);
  return value >= 1 ? value : null;
}

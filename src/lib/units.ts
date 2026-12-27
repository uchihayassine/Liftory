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

/** Text for an input field: no thousands separators. */
export function loadInputText(kg: number | null, unit: Unit) {
  return kg === null ? '' : String(Math.round(fromKg(kg, unit) * 100) / 100);
}

/** Accepts "62.5" and "62,5". Returns null for anything that is not a plain positive number or zero. */
export function parseDecimal(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value <= 5000 ? value : null;
}

export function parseReps(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,4}$/.test(clean)) return null;
  const value = Number(clean);
  return value >= 1 ? value : null;
}

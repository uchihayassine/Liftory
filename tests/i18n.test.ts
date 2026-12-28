import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXERCISES } from '@/data/exercises';
import { howTo } from '@/data/how-to';
import { HOW_TO_TN } from '@/data/how-to-tn';
import { count, setLanguage, t } from '@/i18n';
import { TN } from '@/i18n/tn';
import { formatDate, weekdayName } from '@/lib/dates';
import { describeSet } from '@/lib/labels';
import { parseDecimal, parseReps } from '@/lib/units';

const plain = (text: string) => text.replace(/[\u2068\u2069]/g, '');

describe('Tunisian texts', () => {
  it('keeps every placeholder and every bold part', () => {
    const parts = (text: string) => [...(text.match(/\{\w+\}|\*\*/g) ?? [])].sort();
    for (const [en, tn] of Object.entries(TN)) expect([en, parts(tn)]).toEqual([en, parts(en)]);
  });

  it('has instructions for every built-in exercise and no others', () => {
    expect(Object.keys(HOW_TO_TN).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  });
});

describe('in Tunisian', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { documentElement: {} });
    setLanguage('tn');
  });
  afterEach(() => {
    setLanguage('en');
    vi.unstubAllGlobals();
  });

  it('counts with the plural from 2 to 10 only', () => {
    expect([1, 2, 10, 11].map((n) => plain(count(n, 'set')))).toEqual(['1 سيري', '2 سيريات', '10 سيريات', '11 سيري']);
  });

  it('keeps numbers and units in left-to-right order', () => {
    expect(describeSet({ loadKg: 60, reps: 10 }, 'weighted', 'kg')).toBe('\u206860 kg × 10\u2069');
  });

  it('translates dates and built-in instructions, but not the words of a custom exercise', () => {
    expect(formatDate(new Date(2026, 1, 3, 12).getTime(), true)).toContain('فيفري');
    expect(weekdayName(1)).toBe('إثنين');
    const bench = EXERCISES.find((e) => e.id === 'bb-bench')!;
    expect(howTo(bench).instructions).toBe(HOW_TO_TN['bb-bench']![0]);
    expect(howTo({ ...bench, custom: true }).instructions).toBe(bench.instructions);
    expect(t('Chest')).toBe('صدر');
  });
});

it('accepts numbers typed on an Arabic keyboard', () => {
  expect(parseDecimal('٦٢٫٥')).toBe(62.5);
  expect(parseReps('١٠')).toBe(10);
});

'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/i18n';
import { newId } from '@/lib/db';
import { mealKcal, saveMeal, type ReadMeal } from '@/lib/meals';
import { save } from '@/lib/notify';
import type { Meal, MealItem } from '@/lib/types';
import { withKcal } from '@/lib/units';
import { Button, Field, IconButton, inputClass, parseWhole } from './ui';

interface Row {
  id: string;
  name: string;
  grams: string;
  kcal: string;
  /** Keeps the calories in step while the grams are corrected. Null when there is nothing to scale. */
  perGram: number | null;
}
const parseGrams = parseWhole(1, 5000);
const parseKcal = parseWhole(0, 9999);

const toRow = (i: Omit<MealItem, 'id'> & { id?: string }): Row => ({
  id: i.id ?? newId(),
  name: i.name,
  grams: i.grams ? String(i.grams) : '',
  kcal: String(i.kcal),
  perGram: i.grams ? i.kcal / i.grams : null,
});
const emptyRow = (): Row => ({ id: newId(), name: '', grams: '', kcal: '', perGram: null });

/** Checks and corrects a meal before it is saved: one read from a photo, one typed by hand, or a saved one. */
export function MealForm({ meal, read, at, onSaved }: { meal?: Meal; read?: ReadMeal; at: number; onSaved: () => void }) {
  const [name, setName] = useState(meal?.name ?? read?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => (meal ?? read)?.items.map(toRow) ?? [emptyRow()]);
  const [error, setError] = useState('');
  const total = mealKcal(rows.map((r) => ({ kcal: parseKcal(r.kcal) ?? 0 })));

  const change = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const used = rows.filter((r) => r.name.trim() || r.grams.trim() || r.kcal.trim());
        if (!used.length || used.some((r) => parseKcal(r.kcal) === null)) return setError(t('Enter the calories as a whole number, such as 450.'));
        if (used.some((r) => r.grams.trim() && parseGrams(r.grams) === null)) return setError(t('Enter the grams as a whole number, or leave them empty.'));
        const items = used.map((r) => ({ id: r.id, name: r.name.trim(), grams: parseGrams(r.grams), kcal: parseKcal(r.kcal)! }));
        const title = name.trim() || items.map((i) => i.name).filter(Boolean).join(t(', ')).slice(0, 200) || t('Meal');
        if (await save(saveMeal({ id: meal?.id, name: title, at: meal?.at ?? at, items }))) onSaved();
      }}
    >
      {read && <p className="text-muted">{t('This is an estimate. Correct the grams if a portion looks wrong, and the calories follow.')}</p>}
      <Field label={t('Meal name')}>
        <input value={name} maxLength={200} autoComplete="off" placeholder={t('Optional')} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>
      <ul className="grid gap-3">
        {rows.map((r, i) => (
          <li key={r.id} className="rounded-2xl bg-raised p-3" data-testid="meal-item">
            <div className="flex items-center gap-1">
              <input aria-label={t('Food {n}', { n: i + 1 })} placeholder={t('Food')} value={r.name} maxLength={200} autoComplete="off" onChange={(e) => change(r.id, { name: e.target.value })} className={inputClass} />
              {rows.length > 1 && <IconButton label={t('Remove food {n}', { n: i + 1 })} onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}><X className="size-5" aria-hidden /></IconButton>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label>
                <span className="mb-1 block text-sm text-muted">{t('Grams')}</span>
                <input
                  aria-label={t('Grams of food {n}', { n: i + 1 })} value={r.grams} inputMode="numeric" autoComplete="off" className={inputClass}
                  onChange={(e) => {
                    const grams = parseGrams(e.target.value);
                    change(r.id, { grams: e.target.value, ...(grams && r.perGram !== null && { kcal: String(Math.min(9999, Math.round(grams * r.perGram))) }) });
                  }}
                />
              </label>
              <label>
                <span className="mb-1 block text-sm text-muted">{t('Calories')}</span>
                <input
                  aria-label={t('Calories of food {n}', { n: i + 1 })} value={r.kcal} inputMode="numeric" autoComplete="off" className={inputClass}
                  onChange={(e) => {
                    const [kcal, grams] = [parseKcal(e.target.value), parseGrams(r.grams)];
                    change(r.id, { kcal: e.target.value, perGram: kcal !== null && grams ? kcal / grams : null });
                  }}
                />
              </label>
            </div>
          </li>
        ))}
      </ul>
      <Button look="ghost" className="justify-self-start px-2" onClick={() => setRows((all) => [...all, emptyRow()])}><Plus className="size-5" aria-hidden />{t('Add food')}</Button>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{t('Total')}</span>
        <output className="headline text-3xl">{withKcal(total)}</output>
      </p>
      <p role="alert" className="text-danger empty:hidden">{error}</p>
      <Button look="primary" type="submit">{t('Save meal')}</Button>
    </form>
  );
}

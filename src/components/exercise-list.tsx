'use client';

import { Check, ChevronRight, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { count, t, type Text } from '@/i18n';
import { db, newId } from '@/lib/db';
import { useAppData } from '@/lib/hooks';
import { save } from '@/lib/notify';
import { EQUIPMENT, KINDS, MUSCLES } from '@/lib/types';
import type { Equipment, Exercise, Kind, Muscle } from '@/lib/types';
import { Button, Choice, cx, Empty, Field, inputClass, Sheet, Switch } from './ui';

/** Searchable library. Rows link to the exercise, or toggle a selection when `onToggle` is given. */
export function ExerciseList({ selected, onToggle, onCreate }: {
  selected?: string[]; onToggle?: (exercise: Exercise) => void; onCreate: (name: string) => void;
}) {
  const { exercises } = useAppData();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const words = useDeferredValue(query).toLowerCase().split(/[\s-]+/).filter(Boolean);

  const found = exercises.filter((e) => {
    if (muscle && e.primary !== muscle && !e.secondary.includes(muscle as Muscle)) return false;
    if (equipment && e.equipment !== equipment) return false;
    const text = `${e.name} ${e.primary} ${e.equipment} ${t(e.primary)} ${t(e.equipment)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  // Main muscle first, then exercises that only assist it.
  if (muscle) found.sort((a, b) => Number(b.primary === muscle) - Number(a.primary === muscle));

  const row = (e: Exercise, end: React.ReactNode) => (
    <>
      <span className="min-w-0 flex-1 text-start">
        <span className="block font-semibold">{e.name}</span>
        <span className="block text-sm text-muted">{t(e.primary)} · {t(e.equipment)}{e.custom && ` · ${t('Custom')}`}</span>
      </span>
      {end}
    </>
  );
  const rowClass = 'flex min-h-16 w-full items-center gap-3 border-b border-line py-2';

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-3.5 start-3.5 size-5 text-muted" aria-hidden />
        <input
          type="search"
          aria-label={t('Search exercises')}
          placeholder={t('Search exercises')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={cx(inputClass, 'ps-11')}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select aria-label={t('Muscle')} value={muscle} onChange={(e) => setMuscle(e.target.value)} className={inputClass}>
          <option value="">{t('All muscles')}</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
        </select>
        <select aria-label={t('Equipment')} value={equipment} onChange={(e) => setEquipment(e.target.value)} className={inputClass}>
          <option value="">{t('All equipment')}</option>
          {EQUIPMENT.map((m) => <option key={m} value={m}>{t(m)}</option>)}
        </select>
      </div>
      <div className="my-2 flex items-center justify-between gap-2">
        <p className="text-sm text-muted" role="status">{count(found.length, 'exercise')}</p>
        <Button look="ghost" className="px-2" onClick={() => onCreate(query.trim())}><Plus className="size-5" aria-hidden />{t('Custom exercise')}</Button>
      </div>
      {found.length ? (
        <ul>
          {found.map((e) => {
            const picked = selected?.includes(e.id) ?? false;
            return (
              <li key={e.id}>
                {onToggle ? (
                  <button type="button" aria-pressed={picked} onClick={() => onToggle(e)} className={rowClass}>
                    {row(e, (
                      <span className={cx('grid size-7 place-items-center rounded-full border-2', picked ? 'border-transparent bg-brand text-ink' : 'border-field')}>
                        {picked && <Check className="size-4" strokeWidth={3} aria-hidden />}
                      </span>
                    ))}
                  </button>
                ) : (
                  <Link href={`/exercises/detail?id=${e.id}`} className={rowClass}>
                    {row(e, <ChevronRight className="text-muted rtl:-scale-x-100" aria-hidden />)}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={t('No match')}>{t('Try fewer words, clear the filters, or add it as a custom exercise.')}</Empty>
      )}
    </div>
  );
}

/** Picks several exercises, or exactly one when `single` is set. */
export function ExercisePicker({ open, onClose, single, title, onPick }: {
  open: boolean; onClose: () => void; single?: boolean; title: string; onPick: (exercises: Exercise[]) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} tall>
      <PickerBody single={single} onPick={(list) => { onPick(list); onClose(); }} />
    </Sheet>
  );
}

function PickerBody({ single, onPick }: { single?: boolean; onPick: (exercises: Exercise[]) => void }) {
  const [picked, setPicked] = useState<Exercise[]>([]);
  const [creating, setCreating] = useState<string | null>(null);

  if (creating !== null) {
    return <ExerciseForm initialName={creating} onCancel={() => setCreating(null)} onSaved={(e) => onPick([...picked, e])} />;
  }
  return (
    <>
      <div className="flex-1">
        <ExerciseList
          selected={picked.map((e) => e.id)}
          onCreate={setCreating}
          onToggle={(e) => {
            if (single) onPick([e]);
            else setPicked((p) => (p.some((x) => x.id === e.id) ? p.filter((x) => x.id !== e.id) : [...p, e]));
          }}
        />
      </div>
      {picked.length > 0 && (
        <div className="sticky -bottom-5 -mx-5 -mb-5 border-t border-line bg-panel px-5 py-3">
          <Button look="primary" className="w-full" onClick={() => onPick(picked)}>
            {t('Add {exercises}', { exercises: count(picked.length, 'exercise') })}
          </Button>
        </div>
      )}
    </>
  );
}

const KIND_LABEL: Record<Kind, Text> = { weighted: 'Weight lifted', bodyweight: 'Bodyweight', assisted: 'Assisted' };

export function ExerciseForm({ initial, initialName = '', onSaved, onCancel }: {
  initial?: Exercise; initialName?: string; onSaved: (exercise: Exercise) => void; onCancel: () => void;
}) {
  const { exercises } = useAppData();
  const [form, setForm] = useState<Exercise>(
    () => initial ?? {
      id: newId(), name: initialName, primary: 'Chest', secondary: [], equipment: 'Barbell', kind: 'weighted',
      perHand: false, instructions: '', mistakes: '', custom: true,
    },
  );
  const [error, setError] = useState('');
  const patch = (p: Partial<Exercise>) => setForm((f) => ({ ...f, ...p }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setError(t('Give the exercise a name.'));
    if (exercises.some((x) => x.id !== form.id && x.name.toLowerCase() === name.toLowerCase())) {
      return setError(t('An exercise with this name already exists.'));
    }
    const exercise = { ...form, name, secondary: form.secondary.filter((m) => m !== form.primary), updatedAt: Date.now() };
    if (await save(db.exercises.put(exercise))) onSaved(exercise);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label={t('Name')}>
        <input value={form.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} className={inputClass} aria-describedby="name-error" />
      </Field>
      <p id="name-error" role="alert" className="-mt-3 text-danger empty:hidden">{error}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('Main muscle')}>
          <select value={form.primary} onChange={(e) => patch({ primary: e.target.value as Muscle })} className={inputClass}>
            {MUSCLES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
          </select>
        </Field>
        <Field label={t('Equipment')}>
          <select
            value={form.equipment}
            onChange={(e) => {
              const equipment = e.target.value as Equipment;
              patch({ equipment, perHand: equipment === 'Dumbbell', kind: equipment === 'Bodyweight' ? 'bodyweight' : 'weighted' });
            }}
            className={inputClass}
          >
            {EQUIPMENT.map((m) => <option key={m} value={m}>{t(m)}</option>)}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 font-semibold">{t('Also works')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.filter((m) => m !== form.primary).map((m) => {
            const on = form.secondary.includes(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={on}
                onClick={() => patch({ secondary: on ? form.secondary.filter((x) => x !== m) : [...form.secondary, m] })}
                className={cx('min-h-11 rounded-full px-3.5', on ? 'bg-primary font-semibold text-on-primary' : 'bg-raised')}
              >
                {t(m)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Choice label={t('What the weight means')} value={form.kind} onChange={(kind) => patch({ kind })} options={KINDS.map((value) => ({ value, label: t(KIND_LABEL[value]) }))} />
      {form.kind === 'weighted' && (
        <Switch label={t('Weight is per hand')} hint={t('Volume counts both hands.')} checked={form.perHand} onChange={(perHand) => patch({ perHand })} />
      )}
      <Field label={t('Notes on technique (optional)')}>
        <textarea rows={3} maxLength={1000} value={form.instructions} onChange={(e) => patch({ instructions: e.target.value })} className={cx(inputClass, 'py-2.5')} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onCancel}>{t('Cancel')}</Button>
        <Button look="primary" type="submit">{t('Save exercise')}</Button>
      </div>
    </form>
  );
}

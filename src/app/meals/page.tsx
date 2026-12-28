'use client';

import { Camera, ChevronLeft, ChevronRight, Image as ImageIcon, LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalorieBar } from '@/components/calorie-bar';
import { MealForm } from '@/components/meal-form';
import { Button, Card, Empty, Field, IconButton, inputClass, PageHeader, parseWhole, SectionTitle, Sheet } from '@/components/ui';
import { t, type Text } from '@/i18n';
import { addDays, dayKey, dayKeyToTime, formatDate, formatTime } from '@/lib/dates';
import { db, saveSettings } from '@/lib/db';
import { useAppData, useNow } from '@/lib/hooks';
import { MealError, mealKcal, readMealPhoto, timeOn, useMeals, type MealProblem, type ReadMeal } from '@/lib/meals';
import { save, toast } from '@/lib/notify';
import type { Meal } from '@/lib/types';
import { withKcal } from '@/lib/units';

const PROBLEMS: Record<Exclude<MealProblem, 'code'>, Text> = {
  offline: 'Reading a photo needs the internet. Try again when you are connected, or type the meal in.',
  'not-set-up': 'Reading photos is not set up on the server yet. You can type the meal in.',
  limit: 'The photo service has reached its limit for now. Try again later, or type the meal in.',
  'no-food': 'No food was found on this photo. Try another one, or type the meal in.',
  unreadable: 'This photo could not be opened. Try a JPEG or PNG.',
  failed: 'The photo could not be read. Try again, or type the meal in.',
};

/** What the sheet for adding or changing a meal shows. */
type Step =
  | { at: 'reading'; file: File }
  | { at: 'code'; file: File; wrong: boolean }
  | { at: 'problem'; file: File; code: Exclude<MealProblem, 'code'> }
  | { at: 'form'; read?: ReadMeal; meal?: Meal };

export default function MealsPage() {
  const { settings } = useAppData();
  const today = dayKey(useNow(60_000));
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const meals = useMeals(day);
  const [step, setStep] = useState<Step | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  // Counts readings, so the answer to one that was closed is dropped.
  const reading = useRef(0);

  const close = () => {
    reading.current++;
    setStep(null);
  };
  const read = async (file: File, code = settings.mealCode) => {
    if (!code) return setStep({ at: 'code', file, wrong: false });
    const mine = ++reading.current;
    setStep({ at: 'reading', file });
    try {
      const result = await readMealPhoto(file, code);
      if (code !== settings.mealCode) await save(saveSettings({ mealCode: code }));
      if (mine === reading.current) setStep({ at: 'form', read: result });
    } catch (error) {
      if (!(error instanceof MealError)) console.error(error);
      const problem = error instanceof MealError ? error.code : 'failed';
      if (mine === reading.current) setStep(problem === 'code' ? { at: 'code', file, wrong: true } : { at: 'problem', file, code: problem });
    }
  };
  const move = (days: number) => {
    const next = dayKey(addDays(dayKeyToTime(day), days));
    setPicked(next >= today ? null : next);
  };

  return (
    <>
      <PageHeader title={t('Meals')} back="/" />
      <Card>
        <div className="flex items-center justify-between gap-2">
          <IconButton label={t('Previous day')} onClick={() => move(-1)}><ChevronLeft className="rtl:-scale-x-100" aria-hidden /></IconButton>
          <h2 className="font-semibold" aria-live="polite">{day === today ? t('Today') : formatDate(dayKeyToTime(day))}</h2>
          <IconButton label={t('Next day')} disabled={day === today} onClick={() => move(1)}><ChevronRight className="rtl:-scale-x-100" aria-hidden /></IconButton>
        </div>
        <div className="mt-2 text-center"><CalorieBar kcal={mealKcal((meals ?? []).flatMap((m) => m.items))} goal={settings.kcalGoal} /></div>
        <Button look="ghost" className="mt-1 w-full" onClick={() => setGoalOpen(true)}>{settings.kcalGoal ? t('Change daily goal') : t('Set a daily goal')}</Button>
      </Card>

      <div className="mt-4 grid gap-2">
        <PhotoButton look="primary" camera onPick={read}><Camera aria-hidden />{t('Take a photo')}</PhotoButton>
        <div className="grid grid-cols-2 gap-2">
          <PhotoButton look="glass" onPick={read}><ImageIcon aria-hidden />{t('Choose a photo')}</PhotoButton>
          <Button look="glass" className="px-3" onClick={() => setStep({ at: 'form' })}><Pencil className="size-5" aria-hidden />{t('Type it in')}</Button>
        </div>
        <p className="text-sm text-muted">{t('Meal photos are sent to Google to be read. Liftory does not keep them.')}</p>
      </div>

      <SectionTitle>{t('Eaten')}</SectionTitle>
      {meals?.length === 0 && <Empty title={t('No meals logged')}>{t('Take a photo of your plate to count its calories.')}</Empty>}
      {!!meals?.length && (
        <Card>
          <ul>
            {meals.map((m) => (
              <li key={m.id} className="flex items-center gap-1 border-b border-line last:border-0" data-testid="meal">
                <button type="button" className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-start" onClick={() => setStep({ at: 'form', meal: m })}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{m.name}</span>
                    <span className="block text-sm text-muted">{formatTime(m.at)}</span>
                  </span>
                  <span className="font-bold whitespace-nowrap tabular-nums">{withKcal(mealKcal(m.items))}</span>
                </button>
                <IconButton label={t('Delete {name}', { name: m.name })} onClick={async () => {
                  await save(db.meals.delete(m.id));
                  toast(t('Deleted {name}', { name: m.name }), () => db.meals.put(m));
                }}><Trash2 className="size-5" aria-hidden /></IconButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Sheet open={step !== null} onClose={close} title={step?.at === 'form' && step.meal ? t('Edit meal') : t('Add meal')}>
        {step && 'file' in step && <Preview file={step.file} />}
        {step?.at === 'reading' && (
          <p role="status" className="flex items-center justify-center gap-2 py-6 font-semibold"><LoaderCircle className="animate-spin" aria-hidden />{t('Counting the calories…')}</p>
        )}
        {step?.at === 'code' && <CodeForm wrong={step.wrong} onSubmit={(code) => read(step.file, code)} />}
        {step?.at === 'problem' && (
          <>
            <p role="alert" className="mb-5">{t(PROBLEMS[step.code])}</p>
            <div className="grid gap-2">
              {step.code !== 'unreadable' && step.code !== 'no-food' && <Button look="primary" onClick={() => read(step.file)}>{t('Try again')}</Button>}
              <Button onClick={() => setStep({ at: 'form' })}>{t('Type it in')}</Button>
            </div>
          </>
        )}
        {step?.at === 'form' && (
          <MealForm meal={step.meal} read={step.read} at={timeOn(day)} onSaved={() => { close(); toast(t('Meal saved')); }} />
        )}
      </Sheet>
      <Sheet open={goalOpen} onClose={() => setGoalOpen(false)} title={t('Daily goal')}>
        <GoalForm goal={settings.kcalGoal} onSaved={() => setGoalOpen(false)} />
      </Sheet>
    </>
  );
}

function PhotoButton({ look, camera, onPick, children }: {
  look: 'primary' | 'glass'; camera?: boolean; onPick: (file: File) => void; children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input} type="file" accept="image/*" capture={camera ? 'environment' : undefined} hidden
        data-testid={camera ? 'meal-camera' : 'meal-photo'}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onPick(file);
        }}
      />
      <Button look={look} className="px-3" onClick={() => input.current?.click()}>{children}</Button>
    </>
  );
}

function Preview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- local file
  return <img ref={image} alt={t('Your meal')} className="mb-4 h-48 w-full shrink-0 rounded-2xl bg-raised object-cover" />;
}

function CodeForm({ wrong, onSubmit }: { wrong: boolean; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (code.trim()) onSubmit(code.trim()); }}>
      <Field label={t('Photo code')} hint={t('The code you chose when setting up photo reading. It is asked once on each device.')}>
        <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} className={inputClass} />
      </Field>
      <p role="alert" className="text-danger empty:hidden">{wrong && t('This code is not right.')}</p>
      <Button look="primary" type="submit">{t('Read the photo')}</Button>
    </form>
  );
}

const parseGoal = parseWhole(500, 9999);

function GoalForm({ goal, onSaved }: { goal: number | null; onSaved: () => void }) {
  const [text, setText] = useState(goal ? String(goal) : '');
  const [error, setError] = useState('');
  const store = async (kcalGoal: number | null) => {
    await save(saveSettings({ kcalGoal }));
    onSaved();
  };
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const value = parseGoal(text);
        if (value === null) return setError(t('Enter a whole number from 500 to 9999.'));
        void store(value);
      }}
    >
      <Field label={t('Calories per day')}>
        <input value={text} inputMode="numeric" autoComplete="off" onChange={(e) => setText(e.target.value)} className={inputClass} />
      </Field>
      <p role="alert" className="text-danger empty:hidden">{error}</p>
      <Button look="primary" type="submit">{t('Save')}</Button>
      {goal !== null && <Button onClick={() => store(null)}>{t('Remove goal')}</Button>}
    </form>
  );
}

'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BodyWeightForm } from '@/components/body-weight-form';
import { StrengthChart } from '@/components/strength-chart';
import { TrendChart } from '@/components/trend-chart';
import { Button, Card, Empty, Field, IconButton, inputClass, PageHeader, SectionTitle, Sheet } from '@/components/ui';
import { t } from '@/i18n';
import { countedSets } from '@/lib/calc';
import { dayKeyToTime, formatDate } from '@/lib/dates';
import { db } from '@/lib/db';
import { useAppData } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { SessionExercise } from '@/lib/types';
import { fromKg, withUnit } from '@/lib/units';

export default function ProgressPage() {
  const { sessions, bodyWeights, settings: { unit } } = useAppData();
  const [picked, setPicked] = useState('');
  const [weighing, setWeighing] = useState(false);

  // Exercises that have been done, most recent first.
  const trained = new Map<string, SessionExercise>();
  for (const s of sessions) for (const e of s.exercises) if (countedSets(e).length && !trained.has(e.exerciseId)) trained.set(e.exerciseId, e);
  const exercise = trained.get(picked) ?? [...trained.values()][0];

  return (
    <>
      <PageHeader title={t('Progress')} />
      <SectionTitle>{t('Strength')}</SectionTitle>
      {exercise ? (
        <Card className="grid gap-4">
          <Field label={t('Exercise')}>
            <select value={exercise.exerciseId} onChange={(e) => setPicked(e.target.value)} className={inputClass}>
              {[...trained.values()].map((e) => <option key={e.exerciseId} value={e.exerciseId}>{e.name}</option>)}
            </select>
          </Field>
          <StrengthChart exerciseId={exercise.exerciseId} kind={exercise.kind} perHand={exercise.perHand} />
        </Card>
      ) : (
        <Empty title={t('No strength data yet')}>{t('Finish a workout to see how your lifts change.')}</Empty>
      )}

      <div id="body-weight" className="scroll-mt-4">
        <SectionTitle action={<Button onClick={() => setWeighing(true)}>{t('Log weight')}</Button>}>{t('Body weight')}</SectionTitle>
      </div>
      {bodyWeights.length ? (
        <Card>
          <TrendChart title={t('Body weight')} unit={unit} points={bodyWeights.map((w) => ({ time: dayKeyToTime(w.id), value: fromKg(w.kg, unit) }))} />
          <h3 className="mt-4 font-bold">{t('Latest entries')}</h3>
          <ul>
            {bodyWeights.slice(-5).reverse().map((w) => (
              <li key={w.id} className="flex items-center border-b border-line last:border-0">
                <span className="flex-1 text-muted">{formatDate(dayKeyToTime(w.id))}</span>
                <span className="font-bold tabular-nums">{withUnit(w.kg, unit, 1)}</span>
                <IconButton label={t('Delete entry of {date}', { date: formatDate(dayKeyToTime(w.id)) })} onClick={async () => {
                  await save(db.bodyWeights.delete(w.id));
                  toast(t('Entry deleted'), () => db.bodyWeights.put(w));
                }}><Trash2 className="size-5" aria-hidden /></IconButton>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Empty title={t('No body weight yet')}>{t('Log it now and then to see the trend.')}</Empty>
      )}
      <Sheet open={weighing} onClose={() => setWeighing(false)} title={t('Log body weight')}>
        <BodyWeightForm onSaved={() => setWeighing(false)} />
      </Sheet>
    </>
  );
}

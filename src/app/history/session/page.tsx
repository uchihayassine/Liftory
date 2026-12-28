'use client';

import { Check, Pencil, Repeat, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStartWorkout } from '@/components/start-workout';
import { SendToStrava } from '@/components/activities';
import { Button, Card, ConfirmSheet, Empty, LinkButton, PageHeader, SectionTitle, Stat } from '@/components/ui';
import { count, t } from '@/i18n';
import { activeMs, comparableSession, sessionMuscles, sessionSetCount, sessionVolume, unweightedReps } from '@/lib/calc';
import { formatDate, formatDuration, formatTime } from '@/lib/dates';
import { deleteSession, sessionFromRepeat } from '@/lib/db';
import { useAppData, useParam } from '@/lib/hooks';
import { describeSet, SET_TYPE_LABEL, setMarks } from '@/lib/labels';
import { save, toast } from '@/lib/notify';
import { withUnit } from '@/lib/units';

export default function SessionPage() {
  const { sessions, settings: { unit } } = useAppData();
  const id = useParam('id');
  const justSaved = useParam('saved') === '1';
  const router = useRouter();
  const start = useStartWorkout();
  const [deleting, setDeleting] = useState(false);
  const s = sessions.find((x) => x.id === id);

  if (!s) return <Empty title={t('Workout not found')}><LinkButton className="mt-3" href="/history">{t('Back to history')}</LinkButton></Empty>;

  const volume = sessionVolume(s);
  const reps = unweightedReps(s);
  const before = comparableSession(sessions, s);
  const change = before ? volume - sessionVolume(before) : 0;

  return (
    <>
      <PageHeader title={s.name} back="/history" />
      {justSaved && (
        <p className="bg-brand headline mb-4 flex items-center gap-3 rounded-3xl p-5 text-2xl text-ink" role="status">
          <Check className="size-8 shrink-0" strokeWidth={3} aria-hidden />{t('Workout saved')}
        </p>
      )}
      <p className="mb-3 text-muted">
        {formatDate(s.startedAt)}, {formatTime(s.startedAt)}
      </p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t('Training time')} value={formatDuration(activeMs(s, s.startedAt))} />
        <Stat label={t('Exercises')} value={s.exercises.length} />
        <Stat label={t('Sets')} value={sessionSetCount(s)} />
        <Stat label={t('Volume')} value={<span data-testid="volume">{withUnit(volume, unit, 1)}</span>} />
        {reps > 0 && <Stat label={t('Bodyweight and assisted reps')} value={reps} />}
      </dl>
      {before && volume > 0 && sessionVolume(before) > 0 && (
        <p className="mt-3">
          {change === 0
            ? t('Same volume as')
            : t(change > 0 ? '{weight} more volume than' : '{weight} less volume than', { weight: withUnit(Math.abs(change), unit, 1) })}{' '}
          <Link href={`/history/session?id=${before.id}`} className="font-semibold text-accent underline">{t('{name} on {date}', { name: before.name, date: formatDate(before.startedAt) })}</Link>.
        </p>
      )}
      <p className="mt-3 text-muted">{sessionMuscles(s).map((m) => `${t(m.muscle)} ${count(m.sets, 'set')}`).join(' · ')}</p>
      {s.notes && <p className="mt-3 whitespace-pre-wrap">{s.notes}</p>}

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button look="primary" onClick={() => start(sessionFromRepeat(s))}><Repeat aria-hidden />{t('Repeat')}</Button>
        <LinkButton href={`/history/edit?id=${s.id}`}><Pencil className="size-5" aria-hidden />{t('Edit')}</LinkButton>
      </div>
      <SendToStrava session={s} />

      <SectionTitle>{t('Exercises')}</SectionTitle>
      <div className="grid gap-3">
        {s.exercises.map((e) => {
          const marks = setMarks(e.sets);
          return (
            <Card key={e.id} aria-label={e.name}>
              <h3 className="font-bold"><Link href={`/exercises/detail?id=${e.exerciseId}`}>{e.name}</Link></h3>
              {e.perHand && <p className="text-sm text-muted">{t('Weight per hand')}</p>}
              <ol className="mt-2 grid gap-1">
                {e.sets.map((x, i) => (
                  <li key={x.id} className={x.done ? '' : 'text-muted line-through'} data-testid="saved-set">
                    <span className="me-2 inline-grid size-7 place-items-center rounded-lg bg-raised text-sm font-bold">{marks[i]}</span>
                    {describeSet(x, e.kind, unit)}
                    {(x.type !== 'working' || x.rpe !== null) && (
                      <span className="text-sm text-muted"> · {[x.type !== 'working' && t(SET_TYPE_LABEL[x.type]), x.rpe !== null && `RPE ${x.rpe}`].filter(Boolean).join(' · ')}</span>
                    )}
                  </li>
                ))}
              </ol>
              {e.notes && <p className="mt-2 text-muted">{e.notes}</p>}
            </Card>
          );
        })}
      </div>
      <Button look="danger" className="mt-6 w-full" onClick={() => setDeleting(true)}><Trash2 aria-hidden />{t('Delete workout')}</Button>
      <ConfirmSheet
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('Delete workout?')}
        body={t('It disappears from your history and charts.')}
        action={t('Delete workout')}
        danger
        onConfirm={async () => {
          const undo = await save(deleteSession(s));
          if (!undo) return;
          router.replace('/history');
          toast(t('Workout deleted'), undo);
        }}
      />
    </>
  );
}

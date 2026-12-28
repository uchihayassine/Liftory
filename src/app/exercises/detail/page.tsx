'use client';

import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ExerciseForm } from '@/components/exercise-list';
import { StrengthChart } from '@/components/strength-chart';
import { Button, Card, ConfirmSheet, Empty, LinkButton, PageHeader, SectionTitle, Sheet } from '@/components/ui';
import { t } from '@/i18n';
import { howTo } from '@/data/how-to';
import { countedSets } from '@/lib/calc';
import { formatDate } from '@/lib/dates';
import { db } from '@/lib/db';
import { useAppData, useParam } from '@/lib/hooks';
import { describeSet } from '@/lib/labels';
import { save } from '@/lib/notify';

export default function ExercisePage() {
  const { findExercise, sessions, settings: { unit } } = useAppData();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const e = findExercise(useParam('id') ?? '');
  if (!e) return <Empty title={t('Exercise not found')}><LinkButton className="mt-3" href="/exercises">{t('Back to exercises')}</LinkButton></Empty>;

  const { instructions, mistakes } = howTo(e);
  const history = sessions.flatMap((s) =>
    s.exercises.filter((x) => x.exerciseId === e.id && countedSets(x).length).map((exercise) => ({ session: s, exercise })),
  );
  return (
    <>
      <PageHeader title={e.name} back="/exercises" />
      <Card>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">{t('Main muscle')}</dt><dd className="font-semibold">{t(e.primary)}</dd>
          {e.secondary.length > 0 && <><dt className="text-muted">{t('Also works')}</dt><dd>{e.secondary.map((m) => t(m)).join(t(', '))}</dd></>}
          <dt className="text-muted">{t('Equipment')}</dt><dd>{t(e.equipment)}</dd>
          {e.perHand && <><dt className="text-muted">{t('Weight')}</dt><dd>{t('Log one hand. Volume counts both.')}</dd></>}
        </dl>
        {instructions && <><h2 className="mt-4 font-bold">{t('How to do it')}</h2><p className="whitespace-pre-wrap">{instructions}</p></>}
        {mistakes && <><h2 className="mt-3 font-bold">{t('Common mistakes')}</h2><p>{mistakes}</p></>}
        {e.custom && !e.archived && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={() => setEditing(true)}><Pencil className="size-5" aria-hidden />{t('Edit')}</Button>
            <Button look="danger" onClick={() => setDeleting(true)}><Trash2 className="size-5" aria-hidden />{t('Delete')}</Button>
          </div>
        )}
      </Card>

      {history.length > 0 ? (
        <>
          <SectionTitle>{t('Progress')}</SectionTitle>
          <Card><StrengthChart exerciseId={e.id} kind={e.kind} perHand={e.perHand} /></Card>
          <SectionTitle>{t('History')}</SectionTitle>
          <ul className="grid gap-3">
            {history.slice(0, 20).map(({ session, exercise }) => (
              <li key={exercise.id}>
                <Link href={`/history/session?id=${session.id}`} className="block glass rounded-[28px] p-4">
                  <span className="block text-sm text-muted">{formatDate(session.startedAt)} · {session.name}</span>
                  <span className="block font-semibold">{countedSets(exercise).map((s) => describeSet(s, exercise.kind, unit)).join(t(', '))}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-4"><Empty title={t('Not done yet')}>{t('Your sets and progress will show here.')}</Empty></div>
      )}

      <Sheet open={editing} onClose={() => setEditing(false)} title={t('Edit exercise')}>
        <ExerciseForm initial={e} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} />
      </Sheet>
      <ConfirmSheet
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('Delete exercise?')}
        body={t('It leaves the library. Workouts and routines that already use it keep it.')}
        action={t('Delete exercise')}
        danger
        onConfirm={async () => {
          await save(db.exercises.update(e.id, { archived: true, updatedAt: Date.now() }));
          router.replace('/exercises');
        }}
      />
    </>
  );
}

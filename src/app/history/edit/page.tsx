'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { SessionEditor } from '@/components/session-editor';
import { Button, Empty, LinkButton, LiveText, PageHeader } from '@/components/ui';
import { t } from '@/i18n';
import { editSession, tidySession } from '@/lib/db';
import { useAppData, useParam } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';

export default function EditSessionPage() {
  const { sessions } = useAppData();
  const router = useRouter();
  const id = useParam('id') ?? '';
  const mutate = useMemo(() => editSession(id), [id]);
  const session = sessions.find((s) => s.id === id);
  if (!session) return <Empty title={t('Workout not found')}><LinkButton className="mt-3" href="/history">{t('Back to history')}</LinkButton></Empty>;

  const view = `/history/session?id=${id}`;
  async function done() {
    if (!session!.exercises.some((e) => e.sets.some((s) => s.done))) {
      toast(t('Tick at least one set, or go back and delete the workout'));
      return;
    }
    await save(tidySession(id));
    router.replace(view);
  }
  return (
    <>
      <PageHeader title={t('Edit workout')} back={view}><Button look="primary" onClick={done}>{t('Done')}</Button></PageHeader>
      <p className="mb-3 text-muted">{t('Changes save as you type. Sets that are not ticked are removed when you tap Done.')}</p>
      <LiveText aria-label={t('Workout name')} value={session.name} maxLength={80} onSave={(name) => save(mutate((s) => { s.name = name.trim() || t('Workout'); }))} className="mb-4 font-bold" />
      <SessionEditor session={session} mutate={mutate} live={false} />
    </>
  );
}

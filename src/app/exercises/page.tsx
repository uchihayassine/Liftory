'use client';

import { t } from '@/i18n';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ExerciseForm, ExerciseList } from '@/components/exercise-list';
import { PageHeader, Sheet } from '@/components/ui';

export default function ExercisesPage() {
  const router = useRouter();
  const [creating, setCreating] = useState<string | null>(null);
  return (
    <>
      <PageHeader title={t('Exercises')} back="/workout" />
      <ExerciseList onCreate={setCreating} />
      <Sheet open={creating !== null} onClose={() => setCreating(null)} title={t('Custom exercise')}>
        <ExerciseForm initialName={creating ?? ''} onCancel={() => setCreating(null)} onSaved={(e) => router.push(`/exercises/detail?id=${e.id}`)} />
      </Sheet>
    </>
  );
}

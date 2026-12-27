'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ExerciseForm, ExerciseList } from '@/components/exercise-list';
import { PageHeader, Sheet } from '@/components/ui';

export default function ExercisesPage() {
  const router = useRouter();
  const [creating, setCreating] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="Exercises" back="/workout" />
      <ExerciseList onCreate={setCreating} />
      <Sheet open={creating !== null} onClose={() => setCreating(null)} title="Custom exercise">
        <ExerciseForm initialName={creating ?? ''} onCancel={() => setCreating(null)} onSaved={(e) => router.push(`/exercises/detail?id=${e.id}`)} />
      </Sheet>
    </>
  );
}

'use client';

import { Problem } from '@/components/problem';

export default function PageError({ reset }: { reset: () => void }) {
  return <Problem onRetry={reset} />;
}

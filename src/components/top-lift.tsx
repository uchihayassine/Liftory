'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { count, t } from '@/i18n';
import { metricSeries } from '@/lib/calc';
import { useAppData } from '@/lib/hooks';
import { withUnit } from '@/lib/units';

/** The weighted exercise done in the most workouts, with its heaviest set over time. */
export function TopLift() {
  const { sessions, settings: { unit } } = useAppData();
  const counts = new Map<string, { name: string; n: number }>();
  for (const s of sessions) {
    for (const e of s.exercises) {
      if (e.kind === 'weighted') counts.set(e.exerciseId, { name: e.name, n: (counts.get(e.exerciseId)?.n ?? 0) + 1 });
    }
  }
  const top = [...counts].sort((a, b) => b[1].n - a[1].n)[0];
  if (!top) return null;
  const [id, { name }] = top;
  const points = metricSeries(sessions, id, 'load').slice(-20);
  const last = points.at(-1);
  if (!last) return null;

  const low = Math.min(...points.map((p) => p.value));
  const span = Math.max(...points.map((p) => p.value)) - low || 1;
  const from = points[0]!.time;
  const length = last.time - from || 1;
  const line = points.map((p) => `${((p.time - from) / length) * 300},${68 - ((p.value - low) / span) * 58}`).join(' ');

  return (
    <Link href={`/exercises/detail?id=${id}`} className="mt-3 block glass rounded-[28px] p-4">
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 font-semibold">{name}</span>
        <span className="headline flex shrink-0 items-center gap-2 text-2xl">
          {withUnit(last.value, unit)}
          <ArrowRight className="size-5 text-muted rtl:-scale-x-100" aria-hidden />
        </span>
      </span>
      {points.length > 1 && (
        <svg viewBox="0 0 300 76" preserveAspectRatio="none" className="mt-3 h-19 w-full text-data" aria-hidden>
          <defs>
            <linearGradient id="lift" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity="0.45" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient>
          </defs>
          <polygon points={`0,76 ${line} 300,76`} fill="url(#lift)" />
          <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <span className="mt-1 block text-sm text-muted">{t('Heaviest set, {workouts}', { workouts: count(points.length, 'workout') })}</span>
    </Link>
  );
}

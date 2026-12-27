'use client';

import { ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cx, Empty, inputClass, LinkButton, PageHeader } from '@/components/ui';
import { activeMs, sessionSetCount, sessionVolume } from '@/lib/calc';
import { formatDate, formatDuration } from '@/lib/dates';
import { useAppData } from '@/lib/hooks';
import type { Session } from '@/lib/types';
import { formatLoad } from '@/lib/units';

export default function HistoryPage() {
  const { sessions, settings: { unit } } = useAppData();
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = sessions.filter((s) => {
    const text = [s.name, s.notes, formatDate(s.startedAt, true), ...s.exercises.flatMap((e) => [e.name, e.primary, e.notes])].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const months = new Map<string, Session[]>();
  for (const s of found) {
    const month = new Date(s.startedAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    months.set(month, [...(months.get(month) ?? []), s]);
  }

  if (!sessions.length) {
    return (
      <>
        <PageHeader title="History" />
        <Empty title="No workouts yet">
          Finished workouts are kept here, with every set.
          <LinkButton href="/workout" look="primary" className="mt-4 w-full">Start a workout</LinkButton>
        </Empty>
      </>
    );
  }
  return (
    <>
      <PageHeader title="History" />
      <div className="relative">
        <Search className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted" aria-hidden />
        <input type="search" aria-label="Search history" placeholder="Workout, exercise, muscle or month" value={query} onChange={(e) => setQuery(e.target.value)} className={cx(inputClass, 'pl-11')} />
      </div>
      {!found.length && <div className="mt-4"><Empty title="No match">Try another word.</Empty></div>}
      {[...months].map(([month, list]) => (
        <section key={month}>
          <h2 className="headline mt-7 mb-3 text-2xl">{month}</h2>
          <ul className="grid gap-3">
            {list.map((s) => (
              <li key={s.id}>
                <Link href={`/history/session?id=${s.id}`} data-testid="history-entry" className="flex items-center gap-3 glass rounded-[28px] p-4">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-muted">{formatDate(s.startedAt)}</span>
                    <span className="headline block text-xl break-words">{s.name}</span>
                    <span className="line-clamp-1 text-muted">{s.exercises.map((e) => e.name).join(', ')}</span>
                    <span className="block text-sm text-muted">
                      {formatDuration(activeMs(s, s.startedAt))} · {sessionSetCount(s)} sets
                      {sessionVolume(s) > 0 && ` · ${formatLoad(sessionVolume(s), unit, 0)} ${unit}`}
                    </span>
                  </span>
                  <ChevronRight className="text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

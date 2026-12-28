'use client';

import { ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ActivityCard, AddActivity } from '@/components/activities';
import { cx, Empty, inputClass, LinkButton, PageHeader } from '@/components/ui';
import { count, t } from '@/i18n';
import { activeMs, sessionSetCount, sessionVolume } from '@/lib/calc';
import { formatDate, formatDuration, formatMonth } from '@/lib/dates';
import { useAppData } from '@/lib/hooks';
import type { Activity, Session, Unit } from '@/lib/types';
import { withUnit } from '@/lib/units';

/** A gym workout, or a run or ride. */
type Entry = { at: number; session: Session } | { at: number; activity: Activity };

const searchText = (x: Entry) => {
  const parts = 'activity' in x
    ? [x.activity.name, t(x.activity.sport === 'run' ? 'Run' : 'Ride')]
    : [x.session.name, x.session.notes, ...x.session.exercises.flatMap((e) => [e.name, e.primary, t(e.primary), e.notes])];
  return [...parts, formatDate(x.at, true)].join(' ').toLowerCase();
};

export default function HistoryPage() {
  const { sessions, activities, settings: { unit } } = useAppData();
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const entries: Entry[] = [
    ...sessions.map((session) => ({ at: session.startedAt, session })),
    ...activities.map((activity) => ({ at: activity.startedAt, activity })),
  ].sort((a, b) => b.at - a.at);
  const found = entries.filter((x) => {
    const text = searchText(x);
    return words.every((w) => text.includes(w));
  });
  const months = new Map<string, Entry[]>();
  for (const x of found) {
    const month = formatMonth(x.at);
    months.set(month, [...(months.get(month) ?? []), x]);
  }

  if (!entries.length) {
    return (
      <>
        <PageHeader title={t('History')} />
        <Empty title={t('No workouts yet')}>
          {t('Finished workouts are kept here, with every set.')}
          <LinkButton href="/workout" look="primary" className="mt-4 w-full">{t('Start a workout')}</LinkButton>
        </Empty>
        <div className="mt-3"><AddActivity /></div>
      </>
    );
  }
  return (
    <>
      <PageHeader title={t('History')} />
      <div className="relative">
        <Search className="pointer-events-none absolute top-3.5 start-3.5 size-5 text-muted" aria-hidden />
        <input type="search" aria-label={t('Search history')} placeholder={t('Workout, exercise, muscle or month')} value={query} onChange={(e) => setQuery(e.target.value)} className={cx(inputClass, 'ps-11')} />
      </div>
      <div className="mt-3"><AddActivity /></div>
      {!found.length && <div className="mt-4"><Empty title={t('No match')}>{t('Try another word.')}</Empty></div>}
      {[...months].map(([month, list]) => (
        <section key={month}>
          <h2 className="headline mt-7 mb-3 text-2xl">{month}</h2>
          <ul className="grid gap-3">
            {list.map((x) => (
              <li key={'activity' in x ? x.activity.id : x.session.id}>
                {'activity' in x ? <ActivityCard activity={x.activity} unit={unit} /> : <WorkoutCard session={x.session} unit={unit} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

const WorkoutCard = ({ session: s, unit }: { session: Session; unit: Unit }) => (
  <Link href={`/history/session?id=${s.id}`} data-testid="history-entry" className="flex items-center gap-3 glass rounded-[28px] p-4">
    <span className="min-w-0 flex-1">
      <span className="block text-sm text-muted">{formatDate(s.startedAt)}</span>
      <span className="headline block text-xl break-words">{s.name}</span>
      <span className="line-clamp-1 text-muted">{s.exercises.map((e) => e.name).join(', ')}</span>
      <span className="block text-sm text-muted">
        {formatDuration(activeMs(s, s.startedAt))} · {count(sessionSetCount(s), 'set')}
        {sessionVolume(s) > 0 && ` · ${withUnit(sessionVolume(s), unit, 0)}`}
      </span>
    </span>
    <ChevronRight className="text-muted rtl:-scale-x-100" aria-hidden />
  </Link>
);

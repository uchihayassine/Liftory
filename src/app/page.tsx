'use client';

import { ArrowRight, Moon, Play, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useState } from 'react';
import { BodyWeightForm } from '@/components/body-weight-form';
import { PhotoTop } from '@/components/photo-top';
import { ProgressRing } from '@/components/progress-ring';
import { useStartWorkout } from '@/components/start-workout';
import { Button, Card, cx, Empty, IconButton, SectionTitle, Sheet } from '@/components/ui';
import { activeMs, estimateMinutes, nextRoutine, sessionSetCount, sessionVolume, workoutsThisWeek } from '@/lib/calc';
import { addDays, dayKey, dayKeyToTime, formatClock, formatDate, formatDuration, startOfWeek, WEEK_ORDER, WEEKDAYS } from '@/lib/dates';
import { sessionFromRoutine } from '@/lib/db';
import { useActive, useAppData, useNeedsInstall, useNow } from '@/lib/hooks';
import type { Session, Unit } from '@/lib/types';
import { formatLoad, formatTotal } from '@/lib/units';

export default function Home() {
  const { settings, sessions, routines, findExercise, bodyWeights } = useAppData();
  const active = useActive();
  const now = useNow(1000);
  const start = useStartWorkout();
  const { resolvedTheme, setTheme } = useTheme();
  const needsInstall = useNeedsInstall();
  const [weighing, setWeighing] = useState(false);

  const { unit, weeklyTarget, name } = settings;
  const latest = sessions[0];
  const next = nextRoutine(routines, sessions, now);
  const today = !active && next?.offset === 0 && next.routine.exercises.length > 0 ? next.routine : null;
  const upcoming = next && next.routine !== today ? next : null;
  const week = workoutsThisWeek(sessions, now);
  const weight = bodyWeights.at(-1);

  const action = (
    <>
      <span className="grid size-26 place-items-center rounded-full bg-brand text-ink shadow-[0_8px_30px_#0006] transition-transform active:scale-95">
        <Play className="ml-1.5 size-12 fill-current" aria-hidden />
      </span>
      <span className="max-w-72 rounded-full bg-ink px-4 py-2 text-center font-bold text-white">
        {active ? `Resume workout · ${formatClock(activeMs(active, now))}` : today ? `Start ${today.name}` : 'Start workout'}
      </span>
    </>
  );
  const actionClass = 'grid justify-items-center gap-3 rounded-3xl';

  return (
    <>
      <PhotoTop
        settings={settings}
        panel={
          <>
            <header className="flex items-end gap-3">
              <h1 className="headline min-w-0 flex-1 text-[2.6rem] break-words">
                <span className="block text-muted">{name ? 'Hello' : 'Ready'} </span>
                {name || 'to lift?'}
              </h1>
              <IconButton className="bg-card" label={resolvedTheme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                {resolvedTheme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
              </IconButton>
            </header>

            {needsInstall && (
              <p className="mt-4 rounded-2xl bg-card p-4">
                <strong>Your data is not safe in Safari.</strong> Export a backup from Profile, tap Share, then Add to
                Home Screen, and restore the backup in the app you open from there.
              </p>
            )}

            <Card className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
              <BigNumber value={formatTotal(week.reduce((sum, s) => sum + sessionVolume(s), 0), unit)} label="Lifted" />
              <ProgressRing value={week.length} target={weeklyTarget} />
              <BigNumber value={week.reduce((sum, s) => sum + sessionSetCount(s), 0)} label="Sets" />
            </Card>

            <div className="mt-3 grid grid-cols-[2fr_3fr] gap-3">
              <Link href={upcoming ? `/routines/edit?id=${upcoming.routine.id}` : '/workout'} className="min-w-0 rounded-3xl bg-card p-4">
                <h2 className="font-bold">Next up</h2>
                {upcoming ? (
                  <>
                    <span className="mt-3 block text-sm text-muted">{upcoming.offset === 0 ? 'Today' : upcoming.offset === 1 ? 'Tomorrow' : formatDate(upcoming.time)}</span>
                    <span className="headline line-clamp-2 text-2xl break-words">{upcoming.routine.name}</span>
                    <span className="mt-1 block text-sm text-muted">{upcoming.routine.exercises.length ? `About ${estimateMinutes(upcoming.routine)} min` : 'No exercises yet'}</span>
                  </>
                ) : (
                  <span className="mt-3 block text-sm text-muted">Give a routine training days to plan your week.</span>
                )}
              </Link>
              <WeekBars week={week} now={now} unit={unit} />
            </div>
          </>
        }
      >
        {today ? (
          <button type="button" className={actionClass} onClick={() => start(sessionFromRoutine(today, findExercise))}>{action}</button>
        ) : (
          <Link href="/workout" className={actionClass}>{action}</Link>
        )}
      </PhotoTop>

      <SectionTitle>Latest workout</SectionTitle>
      {latest ? (
        <Link href={`/history/session?id=${latest.id}`} className="flex items-center gap-3 rounded-3xl bg-card p-4">
          <span className="min-w-0 flex-1">
            <span className="headline block text-2xl break-words">{latest.name}</span>
            <span className="mt-1 block text-muted">
              {formatDate(latest.startedAt)} · {formatDuration(activeMs(latest, now))} · {sessionSetCount(latest)} sets
              {sessionVolume(latest) > 0 && ` · ${formatLoad(sessionVolume(latest), unit, 0)} ${unit}`}
            </span>
          </span>
          <ArrowRight aria-hidden />
        </Link>
      ) : (
        <Empty title="Your story starts here">Finish your first workout and it will show up here.</Empty>
      )}

      <SectionTitle>Body weight</SectionTitle>
      <Card className="flex items-center justify-between gap-3">
        {weight ? (
          <Link href="/progress#body-weight">
            <span className="headline block text-4xl">{formatLoad(weight.kg, unit, 1)} {unit}</span>
            <span className="text-muted">{formatDate(dayKeyToTime(weight.id))}</span>
          </Link>
        ) : (
          <p className="text-muted">Not logged yet.</p>
        )}
        <Button onClick={() => setWeighing(true)}>Log weight</Button>
      </Card>

      <Sheet open={weighing} onClose={() => setWeighing(false)} title="Log body weight">
        <BodyWeightForm onSaved={() => setWeighing(false)} />
      </Sheet>
    </>
  );
}

const BigNumber = ({ value, label }: { value: string | number; label: string }) => (
  <p className="min-w-0">
    <span className="headline block text-[1.7rem]">{value}</span>
    <span className="text-sm text-muted">{label}</span>
  </p>
);

/** Volume for each day of this week. A trained day without volume still gets a short bar. */
function WeekBars({ week, now, unit }: { week: Session[]; now: number; unit: Unit }) {
  const monday = startOfWeek(now);
  const days = WEEK_ORDER.map((weekday, i) => {
    const key = dayKey(addDays(monday, i));
    const done = week.filter((s) => dayKey(s.startedAt) === key);
    return { name: WEEKDAYS[weekday]!, today: key === dayKey(now), trained: done.length > 0, kg: done.reduce((sum, s) => sum + sessionVolume(s), 0) };
  });
  const most = Math.max(...days.map((d) => d.kg), 1);
  return (
    <section className="flex min-w-0 flex-col rounded-3xl bg-card p-4">
      <h2 className="font-bold">Volume</h2>
      <ol className="mt-3 flex flex-1 justify-between gap-1">
        {days.map((d) => (
          <li key={d.name} className="flex max-w-7 min-w-0 flex-1 flex-col items-center gap-1.5">
            <span className="relative min-h-16 w-full flex-1 overflow-hidden rounded-md bg-raised">
              {d.trained && <span className="absolute inset-x-0 bottom-0 rounded-md bg-accent" style={{ height: `${Math.max(12, (d.kg / most) * 100)}%` }} />}
            </span>
            <span aria-hidden className={cx('text-xs', d.today ? 'font-bold text-text' : 'text-muted')}>{d.name[0]}</span>
            <span className="sr-only">{d.name}: {d.trained ? `trained, ${formatLoad(d.kg, unit, 0)} ${unit}` : 'no workout'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

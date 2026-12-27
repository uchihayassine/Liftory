'use client';

import { ArrowRight, Check, Moon, Play, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useState } from 'react';
import { BodyWeightForm } from '@/components/body-weight-form';
import { GymBackground } from '@/components/gym-background';
import { ProgressRing } from '@/components/progress-ring';
import { useStartWorkout } from '@/components/start-workout';
import { Button, Card, cx, Empty, IconButton, LinkButton, SectionTitle, Sheet } from '@/components/ui';
import { activeMs, estimateMinutes, nextRoutine, sessionSetCount, sessionVolume, workoutsThisWeek } from '@/lib/calc';
import { addDays, dayKey, dayKeyToTime, formatClock, formatDate, formatDuration, startOfWeek, WEEK_ORDER, WEEKDAYS } from '@/lib/dates';
import { sessionFromRoutine } from '@/lib/db';
import { useActive, useAppData, useNeedsInstall, useNow } from '@/lib/hooks';
import { formatLoad } from '@/lib/units';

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
  const week = workoutsThisWeek(sessions, now);
  const trainedDays = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const weight = bodyWeights.at(-1);
  const monday = startOfWeek(now);

  return (
    <>
      <header className="mb-4 flex items-center gap-3">
        <Link href="/profile" aria-label="Profile" className="brand-gradient headline grid size-12 place-items-center rounded-full text-xl text-ink">
          {name ? name[0]!.toUpperCase() : 'L'}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{formatDate(now)}</p>
          <h1 className="headline truncate text-2xl">{name ? `Hi, ${name}` : 'Ready to lift?'}</h1>
        </div>
        <IconButton label={resolvedTheme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
          {resolvedTheme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </IconButton>
      </header>

      {needsInstall && (
        <p className="mb-4 rounded-2xl bg-card p-4">
          <strong>Your data is not safe in Safari.</strong> Export a backup from Profile, tap Share, then Add to Home
          Screen, and restore the backup in the app you open from there.
        </p>
      )}

      <section className="relative isolate flex min-h-80 flex-col justify-end overflow-hidden rounded-[2rem] p-5 text-white">
        <div className="absolute inset-0 -z-10"><GymBackground settings={settings} /></div>
        {active ? (
          <>
            <p className="font-semibold">In progress · {formatClock(activeMs(active, now))}</p>
            <h2 className="headline mb-4 text-4xl break-words">{active.name}</h2>
            <LinkButton href="/workout" look="primary" className="text-lg"><Play className="fill-current" aria-hidden />Resume workout</LinkButton>
          </>
        ) : (
          <>
            {next?.offset === 0 && <p className="font-semibold">Today · {next.routine.exercises.length} exercises · about {estimateMinutes(next.routine)} min</p>}
            <h2 className="headline mb-4 text-4xl break-words">{next?.offset === 0 ? next.routine.name : 'Write the next chapter'}</h2>
            {next?.offset === 0 && next.routine.exercises.length > 0 ? (
              <Button look="primary" className="text-lg" onClick={() => start(sessionFromRoutine(next.routine, findExercise))}><Play className="fill-current" aria-hidden />Start workout</Button>
            ) : (
              <LinkButton href="/workout" look="primary" className="text-lg"><Play className="fill-current" aria-hidden />Start workout</LinkButton>
            )}
          </>
        )}
      </section>

      <Card className="mt-4">
        <div className="flex items-center gap-5">
          <ProgressRing value={week.length} target={weeklyTarget} />
          <div>
            <h2 className="headline text-xl">This week</h2>
            <p className="mt-1 text-muted">
              {week.length >= weeklyTarget
                ? 'Weekly goal reached.'
                : `${weeklyTarget - week.length} more ${weeklyTarget - week.length === 1 ? 'workout' : 'workouts'} to reach your goal.`}
            </p>
          </div>
        </div>
        <ol className="mt-4 grid grid-cols-7 text-center text-sm">
          {WEEK_ORDER.map((weekday, i) => {
            const day = addDays(monday, i);
            const trained = trainedDays.has(dayKey(day));
            const planned = !trained && day >= new Date(now).setHours(0, 0, 0, 0) && routines.some((r) => r.days.includes(weekday));
            return (
              <li key={weekday} className="grid justify-items-center gap-1">
                <span className="text-muted">{WEEKDAYS[weekday]}</span>
                <span className={cx(
                  'grid size-9 place-items-center rounded-full font-semibold',
                  trained ? 'bg-mint text-ink' : planned ? 'border-2 border-dashed border-field' : dayKey(day) === dayKey(now) && 'bg-raised',
                )}>
                  {trained ? <Check className="size-5" strokeWidth={3} aria-hidden /> : new Date(day).getDate()}
                </span>
                <span className="sr-only">{trained ? 'Trained' : planned ? 'Planned' : ''}</span>
              </li>
            );
          })}
        </ol>
      </Card>

      {next && next.offset > 0 && (
        <Link href={`/routines/edit?id=${next.routine.id}`} className="mt-4 flex items-center gap-3 rounded-3xl bg-card p-4">
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-muted">Next up · {next.offset === 1 ? 'Tomorrow' : formatDate(next.time)}</span>
            <span className="block text-lg font-bold">{next.routine.name}</span>
          </span>
          <ArrowRight aria-hidden />
        </Link>
      )}

      <SectionTitle>Latest workout</SectionTitle>
      {latest ? (
        <Link href={`/history/session?id=${latest.id}`} className="flex items-center gap-3 rounded-3xl bg-card p-4">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">{latest.name}</span>
            <span className="block text-muted">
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
            <span className="headline block text-3xl">{formatLoad(weight.kg, unit, 1)} {unit}</span>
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

'use client';

import { ArrowRight, Camera, Moon, Play, Plus, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useState } from 'react';
import { BodyWeightForm } from '@/components/body-weight-form';
import { CalorieBar } from '@/components/calorie-bar';
import { PhotoTop } from '@/components/photo-top';
import { ProgressRing } from '@/components/progress-ring';
import { useStartWorkout } from '@/components/start-workout';
import { Card, cx, Empty, IconButton, rich, SectionTitle, Sheet } from '@/components/ui';
import { count, t } from '@/i18n';
import { activeMs, estimateMinutes, nextRoutine, sessionSetCount, sessionVolume, workoutsThisWeek } from '@/lib/calc';
import { addDays, dayKey, dayKeyToTime, formatClock, formatDate, formatDuration, startOfWeek, WEEK_ORDER, weekdayLetter, weekdayName } from '@/lib/dates';
import { sessionFromRoutine } from '@/lib/db';
import { useActive, useAppData, useNeedsInstall, useNow } from '@/lib/hooks';
import { mealKcal, useMeals } from '@/lib/meals';
import type { Session, Unit } from '@/lib/types';
import { formatLoad, formatTotal, withUnit } from '@/lib/units';

export default function Home() {
  const { settings, sessions, routines, findExercise, bodyWeights } = useAppData();
  const active = useActive();
  const now = useNow(1000);
  const start = useStartWorkout();
  const meals = useMeals(dayKey(now));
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

  const [title, detail] = active
    ? [active.name, t('In progress, {time}', { time: formatClock(activeMs(active, now)) })]
    : today
      ? [today.name, t('{exercises}, about {n} min', { exercises: count(today.exercises.length, 'exercise'), n: estimateMinutes(today) })]
      : week.some((s) => dayKey(s.startedAt) === dayKey(now))
        ? [t('Done for today'), t('Rest well, or keep going.')]
        : [upcoming && upcoming.offset > 0 ? t('Rest day') : t('Free day'), t('Nothing planned. Train anyway?')];
  const startClass = 'mt-5 flex min-h-15 w-full items-center justify-center gap-2.5 rounded-full bg-primary px-5 text-lg font-semibold text-on-primary transition-transform active:scale-98';
  const startLabel = <><Play className="size-5 fill-current" aria-hidden />{active ? t('Resume workout') : t('Start workout')}</>;

  return (
    <>
      <PhotoTop
        header={
          <header className="flex items-center gap-3">
            <h1 className="min-w-0 flex-1 text-lg font-medium break-words">{name ? t('Hello {name}', { name }) : t('Ready to lift?')}</h1>
            <IconButton className="bg-raised" label={resolvedTheme === 'dark' ? t('Use light theme') : t('Use dark theme')} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
              {resolvedTheme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
            </IconButton>
          </header>
        }
      >
        <h2 className="headline text-[clamp(2.75rem,14vw,3.75rem)] leading-none! break-words rtl:leading-tight!">{title}</h2>
        <p className="mt-2">{detail}</p>
        {today ? (
          <button type="button" className={startClass} onClick={() => start(sessionFromRoutine(today, findExercise))}>{startLabel}</button>
        ) : (
          <Link href="/workout" className={startClass}>{startLabel}</Link>
        )}
      </PhotoTop>

      {needsInstall && (
        <p className="mt-4 glass rounded-[22px] p-4">
          {rich(t('**Your data is not safe in Safari.** Export a backup from Profile, tap Share, then Add to Home Screen, and restore the backup in the app you open from there.'))}
        </p>
      )}

      <Card className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
        <BigNumber value={formatTotal(week.reduce((sum, s) => sum + sessionVolume(s), 0), unit)} label={t('Lifted')} />
        <ProgressRing value={week.length} target={weeklyTarget} />
        <BigNumber value={week.reduce((sum, s) => sum + sessionSetCount(s), 0)} label={t('Sets')} />
      </Card>

      <Link href="/meals" className="glass mt-3 flex items-center gap-3 rounded-[28px] p-4">
        <div className="min-w-0 flex-1">
          <h2 className="mb-1.5 text-sm text-muted">{t('Calories today')}</h2>
          <CalorieBar kcal={mealKcal((meals ?? []).flatMap((m) => m.items))} goal={settings.kcalGoal} />
        </div>
        <span className="flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 font-semibold"><Camera className="size-5" aria-hidden />{t('Add meal')}</span>
      </Link>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card className="relative min-w-0">
          <h2 className="text-sm text-muted">{t('Body weight')}</h2>
          {weight ? (
            <Link href="/progress#body-weight" className="mt-1.5 block">
              <bdi className="headline block text-3xl">{formatLoad(weight.kg, unit, 1)} <span className="text-lg">{unit}</span></bdi>
              <span className="mt-1 block text-sm text-muted">{formatDate(dayKeyToTime(weight.id))}</span>
            </Link>
          ) : (
            <p className="mt-3 text-sm text-muted">{t('Not logged yet.')}</p>
          )}
          <IconButton label={t('Log weight')} className="absolute top-1.5 end-1.5" onClick={() => setWeighing(true)}><Plus aria-hidden /></IconButton>
        </Card>
        <Link href={upcoming ? `/routines/edit?id=${upcoming.routine.id}` : '/workout'} className="min-w-0 glass rounded-[28px] p-4">
          <h2 className="text-sm text-muted">{t('Next up')}</h2>
          {upcoming ? (
            <>
              <span className="headline mt-1.5 line-clamp-2 text-3xl break-words">{upcoming.routine.name}</span>
              <span className="mt-1 block text-sm text-muted">{upcoming.offset === 0 ? t('Today') : upcoming.offset === 1 ? t('Tomorrow') : formatDate(upcoming.time)}</span>
            </>
          ) : (
            <span className="mt-3 block text-sm text-muted">{today ? t('After today, nothing is planned yet.') : t('Give a routine training days to plan your week.')}</span>
          )}
        </Link>
      </div>
      <WeekBars week={week} now={now} unit={unit} />

      <SectionTitle>{t('Latest workout')}</SectionTitle>
      {latest ? (
        <Link href={`/history/session?id=${latest.id}`} className="glass flex items-center gap-3 rounded-[28px] p-4">
          <span className="min-w-0 flex-1">
            <span className="headline block text-2xl break-words">{latest.name}</span>
            <span className="mt-1 block text-muted">
              {formatDate(latest.startedAt)} · {formatDuration(activeMs(latest, now))} · {count(sessionSetCount(latest), 'set')}
              {sessionVolume(latest) > 0 && ` · ${withUnit(sessionVolume(latest), unit, 0)}`}
            </span>
          </span>
          <ArrowRight className="rtl:-scale-x-100" aria-hidden />
        </Link>
      ) : (
        <Empty title={t('Your story starts here')}>{t('Finish your first workout and it will show up here.')}</Empty>
      )}

      <Sheet open={weighing} onClose={() => setWeighing(false)} title={t('Log body weight')}>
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
    return { name: weekdayName(weekday), letter: weekdayLetter(weekday), today: key === dayKey(now), trained: done.length > 0, kg: done.reduce((sum, s) => sum + sessionVolume(s), 0) };
  });
  const most = Math.max(...days.map((d) => d.kg), 1);
  return (
    <section className="glass mt-3 flex min-w-0 flex-col rounded-[28px] p-4">
      <h2 className="text-sm text-muted">{t('Volume per day')}</h2>
      <ol className="mt-3 flex flex-1 justify-between gap-1">
        {days.map((d) => (
          <li key={d.name} className="flex max-w-9 min-w-0 flex-1 flex-col items-center gap-1.5">
            <span className="relative min-h-16 w-full flex-1 overflow-hidden rounded-md bg-raised">
              {d.trained && <span className="absolute inset-x-0 bottom-0 rounded-md bg-data" style={{ height: `${Math.max(12, (d.kg / most) * 100)}%` }} />}
            </span>
            <span aria-hidden className={cx('text-xs', d.today ? 'font-bold text-text' : 'text-muted')}>{d.letter}</span>
            <span className="sr-only">{d.name}: {d.trained ? t('trained, {weight}', { weight: withUnit(d.kg, unit, 0) }) : t('no workout')}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

'use client';

import { Pause, Play, X } from 'lucide-react';
import { useEffect } from 'react';
import { restOverAlert } from '@/lib/alerts';
import { restLeftMs } from '@/lib/calc';
import { formatClock } from '@/lib/dates';
import { editActive } from '@/lib/db';
import { useNow } from '@/lib/hooks';
import { save } from '@/lib/notify';
import type { RestTimer as Rest, Settings } from '@/lib/types';
import { cx, IconButton } from './ui';

/** How long "Rest over" stays up before it clears itself. */
const LINGER_MS = 15_000;

const change = (fn: (rest: Rest) => Rest | null) =>
  save(editActive((s) => { if (s.rest) s.rest = fn(s.rest); }));

export function RestTimer({ rest, settings }: { rest: Rest; settings: Settings }) {
  const now = useNow(250);
  const { sound, vibration } = settings;
  const paused = rest.pausedLeftMs !== null;

  useEffect(() => {
    const wait = rest.deadline - Date.now();
    // Already over, for example after a reload: nothing to announce.
    if (paused || wait <= 0) return;
    const timer = setTimeout(() => restOverAlert({ sound, vibration }), wait);
    return () => clearTimeout(timer);
  }, [rest.deadline, paused, sound, vibration]);

  const left = restLeftMs(rest, now);
  if (!paused && now > rest.deadline + LINGER_MS) return null;
  const over = left === 0;

  const adjust = (sec: number) => change((r) => {
    const next = Math.max(0, restLeftMs(r, Date.now()) + sec * 1000);
    return { ...r, totalSec: Math.max(r.totalSec, next / 1000), deadline: Date.now() + next, pausedLeftMs: r.pausedLeftMs === null ? null : next };
  });

  return (
    <div role="group" aria-label="Rest timer" className="pointer-events-auto relative flex max-lg:mb-4 items-center gap-1 overflow-hidden rounded-full border border-white/20 bg-ink py-1.5 pr-1.5 pl-5 text-white shadow-xl">
      <div className="absolute inset-y-0 left-0 bg-mint/20" style={{ width: `${Math.min(100, (left / (rest.totalSec * 1000)) * 100)}%` }} aria-hidden />
      <span className="relative flex-1 text-xl font-bold tabular-nums" role="timer" data-testid="rest-left">
        {over ? 'Rest over' : formatClock(Math.ceil(left / 1000) * 1000)}
        {paused && <span className="ml-2 text-sm font-semibold">Paused</span>}
      </span>
      <TimerButton label="Take 15 seconds off" onClick={() => adjust(-15)} disabled={over}>−15</TimerButton>
      <TimerButton label="Add 15 seconds" onClick={() => adjust(15)}>+15</TimerButton>
      {!over && (
        <IconButton
          label={paused ? 'Resume rest' : 'Pause rest'}
          className="relative hover:bg-white/15"
          onClick={() => change((r) => r.pausedLeftMs === null
            ? { ...r, pausedLeftMs: restLeftMs(r, Date.now()) }
            : { ...r, deadline: Date.now() + r.pausedLeftMs, pausedLeftMs: null })}
        >
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
        </IconButton>
      )}
      <IconButton label={over ? 'Close timer' : 'Skip rest'} className="relative hover:bg-white/15" onClick={() => change(() => null)}><X aria-hidden /></IconButton>
    </div>
  );
}

const TimerButton = ({ label, className, ...props }: React.ComponentProps<'button'> & { label: string }) => (
  <button type="button" aria-label={label} className={cx('relative min-h-11 min-w-11 rounded-full font-bold hover:bg-white/15 disabled:opacity-40', className)} {...props} />
);

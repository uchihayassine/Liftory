'use client';

import { Pause, Play, X } from 'lucide-react';
import { useEffect } from 'react';
import { t } from '@/i18n';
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
  const share = Math.min(100, (left / (rest.totalSec * 1000)) * 100);

  const adjust = (sec: number) => change((r) => {
    const next = Math.max(0, restLeftMs(r, Date.now()) + sec * 1000);
    return { ...r, totalSec: Math.max(r.totalSec, next / 1000), deadline: Date.now() + next, pausedLeftMs: r.pausedLeftMs === null ? null : next };
  });

  return (
    <div role="group" aria-label={t('Rest timer')} className="glass-bar pointer-events-auto flex items-center gap-0.5 rounded-[34px] py-2.5 pe-2 ps-3.5 text-text shadow-xl">
      <svg viewBox="0 0 40 40" className="me-2.5 size-11 shrink-0 -rotate-90 max-[23rem]:hidden" fill="none" strokeWidth="5" aria-hidden>
        <circle cx="20" cy="20" r="17" className="stroke-raised" />
        <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${share} 100`} className="stroke-rest" />
      </svg>
      <span className="flex-1" role="timer">
        <span className="block text-xs text-muted">{paused ? t('Paused') : t('Rest')}</span>
        <span className={cx('headline block text-rest tabular-nums', over ? 'text-xl' : 'text-4xl leading-none')} data-testid="rest-left">
          {over ? t('Rest over') : formatClock(Math.ceil(left / 1000) * 1000)}
        </span>
      </span>
      <TimerButton label={t('Take 15 seconds off')} onClick={() => adjust(-15)} disabled={over}><bdi dir="ltr">−15</bdi></TimerButton>
      <TimerButton label={t('Add 15 seconds')} onClick={() => adjust(15)}><bdi dir="ltr">+15</bdi></TimerButton>
      {!over && (
        <IconButton
          label={paused ? t('Resume rest') : t('Pause rest')}
          className="hover:bg-raised"
          onClick={() => change((r) => r.pausedLeftMs === null
            ? { ...r, pausedLeftMs: restLeftMs(r, Date.now()) }
            : { ...r, deadline: Date.now() + r.pausedLeftMs, pausedLeftMs: null })}
        >
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
        </IconButton>
      )}
      <IconButton label={over ? t('Close timer') : t('Skip rest')} className="hover:bg-raised" onClick={() => change(() => null)}><X aria-hidden /></IconButton>
    </div>
  );
}

const TimerButton = ({ label, className, ...props }: React.ComponentProps<'button'> & { label: string }) => (
  <button type="button" aria-label={label} className={cx('min-h-11 min-w-11 rounded-full font-semibold hover:bg-raised disabled:opacity-40', className)} {...props} />
);

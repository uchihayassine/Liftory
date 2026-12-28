'use client';

import { Bike, Footprints, RefreshCw, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isolate, t, type Text } from '@/i18n';
import { formatDate, formatDuration } from '@/lib/dates';
import { saveSettings } from '@/lib/db';
import { useAppData, useParam } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import { disconnectStrava, sendToStrava, stravaUrl, syncStrava, type StravaProblem } from '@/lib/strava';
import type { Session, StravaActivity, Unit } from '@/lib/types';
import { formatDistance, formatNumber, formatPace } from '@/lib/units';
import { Button, Card, ConfirmSheet, SectionTitle } from './ui';

const PROBLEM: Record<StravaProblem, Text> = {
  'signed-out': 'You are signed out of Strava. Connect again in Profile.',
  processing: 'Strava is still working on it. Try again in a minute.',
  busy: 'Strava has had too many requests. Try again in 15 minutes.',
  refused: 'Strava did not accept this workout.',
  offline: 'You are offline. Try again with a connection.',
  strava: 'Strava did not answer. Try again later.',
};

/** What the server part reports after Strava's own page, as ?strava=… */
const RETURNED: Record<string, Text> = {
  denied: 'Strava was not connected. Liftory needs both permissions on the Strava page.',
  failed: 'Strava could not be connected. Try again.',
  'not-set-up': 'Strava is not set up in Liftory yet.',
};

/** Strava asks for these words, set apart as a link. */
const linkClass = 'font-bold text-accent underline';

/** Runs a request to Strava and shows how it ended. */
function useStravaRequest() {
  const [busy, setBusy] = useState(false);
  const run = async (request: () => Promise<StravaProblem | null>, success: Text) => {
    setBusy(true);
    const problem = await save(request());
    setBusy(false);
    if (problem !== undefined) toast(t(problem ? PROBLEM[problem] : success));
  };
  return [busy, run] as const;
}

export function StravaCard() {
  const { settings: { stravaConnected } } = useAppData();
  const returned = useParam('strava');
  const router = useRouter();
  const [busy, run] = useStravaRequest();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (returned !== 'connected') return;
    void (async () => {
      await save(saveSettings({ stravaConnected: true }));
      router.replace('/profile');
      toast(t('Connected to Strava'));
      const problem = await save(syncStrava(true));
      if (problem) toast(t(PROBLEM[problem]));
    })();
  }, [returned, router]);

  const message = !stravaConnected && returned ? RETURNED[returned] : undefined;
  return (
    <>
      <SectionTitle>Strava</SectionTitle>
      <Card className="grid gap-3">
        <p>{stravaConnected ? <strong>{t('Connected to Strava')}</strong> : t('Send your gym workouts to Strava, and see your runs and rides in Liftory.')}</p>
        {stravaConnected && <p className="text-muted">{t('Your latest runs and rides are in History. Activities set to "Only You" on Strava are not shown.')}</p>}
        <p className="text-sm text-muted">
          {t('You choose which workouts to send. Their name, exercises, sets and weights go to Strava, and your Strava settings decide who sees them. Notes and photos stay on this device.')}
        </p>
        <p role="alert" className="text-danger empty:hidden">{message && t(message)}</p>
        {stravaConnected ? (
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={() => run(() => syncStrava(true), 'Runs and rides are up to date')}><RefreshCw className="size-5" aria-hidden />{t('Refresh')}</Button>
            <Button onClick={() => setLeaving(true)}>{t('Disconnect')}</Button>
          </div>
        ) : (
          // A page of the server part, not of the app, so the router cannot open it.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          <Button look="primary" onClick={() => (navigator.onLine ? location.assign('/api/strava/connect/') : toast(t(PROBLEM.offline)))}>
            {t('Connect with Strava')}
          </Button>
        )}
      </Card>
      <ConfirmSheet
        open={leaving}
        onClose={() => setLeaving(false)}
        title={t('Disconnect Strava?')}
        body={t('Your runs and rides disappear from Liftory. Workouts you already sent stay on Strava.')}
        action={t('Disconnect')}
        onConfirm={async () => {
          await run(disconnectStrava, 'Strava is disconnected');
          setLeaving(false);
        }}
      />
    </>
  );
}

/** Sends a finished workout, or links to it once sent. */
export function SendToStrava({ session }: { session: Session }) {
  const { settings: { stravaConnected, unit } } = useAppData();
  const [busy, run] = useStravaRequest();
  if (session.stravaId) {
    return <p className="mt-3 text-center"><a href={stravaUrl(session.stravaId)} target="_blank" rel="noreferrer" className={linkClass}>{t('View on Strava')}</a></p>;
  }
  if (!stravaConnected) return null;
  return (
    <Button className="mt-2 w-full" disabled={busy} onClick={() => run(() => sendToStrava(session, unit), 'Workout sent to Strava')}>
      <Send className="size-5 rtl:-scale-x-100" aria-hidden />{busy ? t('Sending…') : t('Send to Strava')}
    </Button>
  );
}

export function ActivityCard({ activity: a, unit }: { activity: StravaActivity; unit: Unit }) {
  const Icon = a.sport === 'run' ? Footprints : Bike;
  const climbed = isolate(unit === 'kg' ? `${formatNumber(a.climbMeters, 0)} m` : `${formatNumber(a.climbMeters / 0.3048, 0)} ft`);
  const details = [
    formatDuration(a.movingSec * 1000),
    formatPace(a.sport, a.meters, a.movingSec, unit),
    a.climbMeters >= 1 && t('{distance} climbed', { distance: climbed }),
  ].filter(Boolean);
  return (
    <a href={stravaUrl(a.id)} target="_blank" rel="noreferrer" data-testid="strava-entry" className="glass flex items-center gap-3 rounded-[28px] p-4">
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">{formatDate(a.startedAt)} · {t(a.sport === 'run' ? 'Run' : 'Ride')}</span>
        <span className="headline block text-xl break-words"><bdi>{a.name}</bdi></span>
        {a.meters > 0 && <span className="headline block text-2xl text-data">{formatDistance(a.meters, unit)}</span>}
        <span className="block text-sm text-muted">{details.join(' · ')}</span>
        {a.device && <span className="block text-sm text-muted"><bdi>{a.device}</bdi></span>}
        <span className={`mt-1 inline-block text-sm ${linkClass}`}>{t('View on Strava')}</span>
      </span>
      <Icon className="shrink-0 text-muted" aria-hidden />
    </a>
  );
}

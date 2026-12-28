'use client';

import { Bike, Copy, Download, Footprints, Plus, Send, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { count, isolate, t, type Text } from '@/i18n';
import { ActivityFileError, readActivity, saveActivity, type FileProblem } from '@/lib/activity-file';
import { formatDate, formatDuration } from '@/lib/dates';
import { db } from '@/lib/db';
import { shareFile } from '@/lib/export-file';
import { useAppData } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { Activity, Session, Unit } from '@/lib/types';
import { formatDistance, formatNumber, formatPace } from '@/lib/units';
import { workoutFile, workoutText } from '@/lib/workout-file';
import { Button, IconButton, rich, Sheet } from './ui';

const linkClass = 'font-semibold text-accent underline';

const PROBLEM: Record<FileProblem, Text> = {
  unreadable: '{file} could not be read. Choose a GPX, TCX or FIT file.',
  'other-sport': '{file} is not a run or a ride.',
};

export function AddActivity({ look }: { look?: 'plain' | 'primary' }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const add = async (files: File[]) => {
    setBusy(true);
    setErrors([]);
    const problems: string[] = [];
    let saved = 0;
    for (const file of files) {
      try {
        const activity = await readActivity(file);
        if ((await save(saveActivity(activity))) !== undefined) saved++;
      } catch (error) {
        problems.push(t(PROBLEM[error instanceof ActivityFileError ? error.problem : 'unreadable'], { file: file.name }));
      }
    }
    setBusy(false);
    setErrors(problems);
    if (saved) toast(t('Added {activities}', { activities: count(saved, 'activity') }));
    if (!problems.length) setOpen(false);
  };

  return (
    <>
      <Button look={look} className="w-full" onClick={() => setOpen(true)}><Plus aria-hidden />{t('Add a run or ride')}</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('Add a run or ride')}>
        <p>{t('Get the file from Strava, then choose it here:')}</p>
        <ol className="mt-3 mb-5 grid list-decimal gap-2 ps-5">
          <li>{t('Open your run or ride on the Strava website. The Strava app has no export.')}</li>
          <li>{rich(t('Press the **…** menu, then **Export GPX** or **Export Original**.'))}</li>
        </ol>
        {/* No file types here: iPhones would then grey out FIT files. */}
        <input
          ref={input}
          type="file"
          multiple
          hidden
          data-testid="activity-input"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length) void add(files);
          }}
        />
        <Button look="primary" disabled={busy} onClick={() => input.current?.click()}>{busy ? t('Adding…') : t('Choose files')}</Button>
        <div role="alert" className="mt-3 grid gap-1 text-danger empty:hidden">{errors.map((e) => <p key={e}>{e}</p>)}</div>
        <p className="mt-3 text-sm text-muted">{t('GPX, TCX and FIT files work, also from Garmin and other watches. They are read on this device and not uploaded.')}</p>
      </Sheet>
    </>
  );
}

export function ActivityCard({ activity: a, unit }: { activity: Activity; unit: Unit }) {
  const kind = t(a.sport === 'run' ? 'Run' : 'Ride');
  const Icon = a.sport === 'run' ? Footprints : Bike;
  const climbed = isolate(unit === 'kg' ? `${formatNumber(a.climbMeters, 0)} m` : `${formatNumber(a.climbMeters / 0.3048, 0)} ft`);
  const details = [
    formatDuration(a.movingSec * 1000),
    formatPace(a.sport, a.meters, a.movingSec, unit),
    a.climbMeters >= 1 && t('{distance} climbed', { distance: climbed }),
  ].filter(Boolean);
  return (
    <article data-testid="activity-entry" className="glass flex items-center gap-3 rounded-[28px] p-4">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm text-muted"><Icon className="size-4" aria-hidden />{formatDate(a.startedAt)} · {kind}</p>
        <h3 className="headline text-xl break-words"><bdi>{a.name || kind}</bdi></h3>
        {a.meters > 0 && <p className="headline text-2xl text-data">{formatDistance(a.meters, unit)}</p>}
        <p className="text-sm text-muted">{details.join(' · ')}</p>
      </div>
      <IconButton
        label={t('Remove {name}', { name: a.name || kind })}
        className="text-muted"
        onClick={async () => {
          await save(db.activities.delete(a.id));
          toast(t('Removed {name}', { name: a.name || kind }), () => db.activities.put(a));
        }}
      >
        <Trash2 aria-hidden />
      </IconButton>
    </article>
  );
}

/** Two free ways to bring a finished workout to Strava. */
export function SendToStrava({ session }: { session: Session }) {
  const { settings: { unit } } = useAppData();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="mt-2 w-full" onClick={() => setOpen(true)}><Send className="size-5 rtl:-scale-x-100" aria-hidden />{t('Send to Strava')}</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('Send to Strava')}>
        <section>
          <h3 className="font-bold">{t('With a file')}</h3>
          <p className="mt-1 mb-3">
            {t('Save the file, then choose it on Strava’s upload page:')}{' '}
            <a href="https://www.strava.com/upload/select" target="_blank" rel="noreferrer" className={linkClass}><bdi>strava.com/upload/select</bdi></a>
          </p>
          <Button
            look="primary"
            className="w-full"
            onClick={async () => {
              try {
                if (await shareFile(await workoutFile(session, unit))) toast(t('Workout file saved'));
              } catch (error) {
                console.error(error);
                toast(t('The file could not be created.'));
              }
            }}
          >
            <Download aria-hidden />{t('Save workout file')}
          </Button>
        </section>
        <section className="mt-6">
          <h3 className="font-bold">{t('In the Strava app')}</h3>
          <p className="mt-1 mb-3">{rich(t('Copy the sets. In Strava, open or create a weight training activity, tap **Add exercises**, then **Text**, and paste.'))}</p>
          <Button
            className="w-full"
            onClick={() => navigator.clipboard.writeText(workoutText(session, unit)).then(() => toast(t('Sets copied')), () => toast(t('The sets could not be copied.')))}
          >
            <Copy aria-hidden />{t('Copy sets as text')}
          </Button>
        </section>
        <p className="mt-5 text-sm text-muted">{t('Your notes stay on this device. Dumbbell weights are for one hand.')}</p>
      </Sheet>
    </>
  );
}

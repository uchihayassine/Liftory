'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { REST_OPTIONS } from '@/components/session-editor';
import { StravaCard } from '@/components/strava';
import { PhotoTop } from '@/components/photo-top';
import { TopLift } from '@/components/top-lift';
import { LanguageChoice, PhotoManager, RestoreButton, TargetChoice, ThemeChoice, UnitChoice } from '@/components/preferences';
import { Button, Card, Choice, Field, LiveText, rich, SectionTitle, Stat, Switch } from '@/components/ui';
import { t } from '@/i18n';
import { saveSettings } from '@/lib/db';
import { activeMs } from '@/lib/calc';
import { formatDate, formatMonth } from '@/lib/dates';
import { exportBackup } from '@/lib/export-file';
import { useAppData } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { Settings } from '@/lib/types';
import { formatNumber, withUnit } from '@/lib/units';

export default function ProfilePage() {
  const { settings: s, sessions, bodyWeights } = useAppData();
  const first = sessions.at(-1);
  const weight = bodyWeights.at(-1);
  const hours = sessions.reduce((sum, x) => sum + activeMs(x, x.startedAt), 0) / 3_600_000;
  const [withPhotos, setWithPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Settings>) => save(saveSettings(patch));

  return (
    <>
      <PhotoTop>
        <h1 className="headline text-5xl break-words">{s.name || t('Profile')}</h1>
        <p className="mt-1">
          {first ? t('Training since {month}', { month: formatMonth(first.startedAt) }) : t('Your numbers build up here as you train.')}
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-2.5">
          <Stat label={t('Workouts')} value={sessions.length} />
          <Stat label={t('Body weight')} value={weight ? withUnit(weight.kg, s.unit, 1) : '–'} />
          <Stat label={t('Trained')} value={t('{n} h', { n: formatNumber(hours, hours < 10 ? 1 : 0) })} />
        </dl>
        <TopLift />
      </PhotoTop>
      <SectionTitle>{t('Preferences')}</SectionTitle>
      <Card className="grid gap-5">
        <Field label={t('Name')}><LiveText value={s.name} maxLength={40} placeholder={t('Optional')} onSave={(name) => set({ name: name.trim() })} /></Field>
        <LanguageChoice />
        <UnitChoice value={s.unit} onChange={(unit) => set({ unit })} />
        <TargetChoice value={s.weeklyTarget} onChange={(weeklyTarget) => set({ weeklyTarget })} />
        <ThemeChoice />
      </Card>

      <StravaCard />

      <SectionTitle>{t('Backup')}</SectionTitle>
      <Card className="grid gap-3">
        <p>
          {rich(t('Your data is saved **only on this device**. Clearing browser data or losing the device erases it. Keep a backup file somewhere else.'))}
        </p>
        <p className="text-muted">{t('Last backup: {date}', { date: s.lastExportAt ? formatDate(s.lastExportAt) : t('never') })}</p>
        <Switch label={t('Include gym photos')} hint={t('Makes the file much larger.')} checked={withPhotos} onChange={setWithPhotos} />
        <Button
          look="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              if (await exportBackup(withPhotos)) toast(t('Backup exported'));
            } catch (error) {
              console.error(error);
              toast(t('The backup could not be created. Try again without photos.'));
            }
            setBusy(false);
          }}
        >
          <Download aria-hidden />{busy ? t('Preparing…') : t('Export backup (JSON)')}
        </Button>
        <RestoreButton />
        <p className="text-sm text-muted">{t('Restoring adds what is missing and keeps the newer version of each workout. It never removes anything.')}</p>
      </Card>

      <SectionTitle>{t('Rest timer')}</SectionTitle>
      <Card className="grid gap-4">
        <Choice label={t('Default rest')} value={s.restSec} onChange={(restSec) => set({ restSec })} options={REST_OPTIONS.map((value) => ({ value, label: t('{n} s', { n: value }) }))} />
        <Switch label={t('Start when a set is ticked')} checked={s.autoRest} onChange={(autoRest) => set({ autoRest })} />
        <Switch label={t('Sound')} hint={t('Only plays while Liftory is open on screen.')} checked={s.sound} onChange={(sound) => set({ sound })} />
        <Switch label={t('Vibration')} hint={t('Not available on iPhone.')} checked={s.vibration} onChange={(vibration) => set({ vibration })} />
      </Card>

      <SectionTitle>{t('Gym photos')}</SectionTitle>
      <Card className="grid gap-4">
        <PhotoManager />
        <Switch label={t('Black and white')} checked={s.photoMono} onChange={(photoMono) => set({ photoMono })} />
        <Switch label={t('Moving background')} hint={t('Turn off for a still photo and less battery use.')} checked={s.photoMotion} onChange={(photoMotion) => set({ photoMotion })} />
        <label className="block">
          <span className="mb-1 block font-semibold">{t('Darken photos')}</span>
          <input type="range" min={0} max={80} step={5} defaultValue={s.photoOverlay} onChange={(e) => set({ photoOverlay: Number(e.target.value) })} className="w-full accent-accent" />
        </label>
      </Card>
      <p className="mt-8 text-center text-sm text-muted">{t('Liftory 1.0 · Every lift tells a story.')}</p>
    </>
  );
}

'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { REST_OPTIONS } from '@/components/session-editor';
import { PhotoManager, RestoreButton, TargetChoice, ThemeChoice, UnitChoice } from '@/components/preferences';
import { Button, Card, Choice, Field, LiveText, PageHeader, SectionTitle, Switch } from '@/components/ui';
import { saveSettings } from '@/lib/db';
import { formatDate } from '@/lib/dates';
import { exportBackup } from '@/lib/export-file';
import { useAppData } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { Settings } from '@/lib/types';

export default function ProfilePage() {
  const { settings: s } = useAppData();
  const [withPhotos, setWithPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Settings>) => save(saveSettings(patch));

  return (
    <>
      <PageHeader title="Profile" />
      <Card className="grid gap-5">
        <Field label="Name"><LiveText value={s.name} maxLength={40} placeholder="Optional" onSave={(name) => set({ name: name.trim() })} /></Field>
        <UnitChoice value={s.unit} onChange={(unit) => set({ unit })} />
        <TargetChoice value={s.weeklyTarget} onChange={(weeklyTarget) => set({ weeklyTarget })} />
        <ThemeChoice />
      </Card>

      <SectionTitle>Backup</SectionTitle>
      <Card className="grid gap-3">
        <p>
          Your data is saved <strong>only on this device</strong>. Clearing browser data or losing the device erases it.
          Keep a backup file somewhere else.
        </p>
        <p className="text-muted">Last backup: {s.lastExportAt ? formatDate(s.lastExportAt) : 'never'}</p>
        <Switch label="Include gym photos" hint="Makes the file much larger." checked={withPhotos} onChange={setWithPhotos} />
        <Button
          look="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              if (await exportBackup(withPhotos)) toast('Backup exported');
            } catch (error) {
              console.error(error);
              toast('The backup could not be created. Try again without photos.');
            }
            setBusy(false);
          }}
        >
          <Download aria-hidden />{busy ? 'Preparing…' : 'Export backup (JSON)'}
        </Button>
        <RestoreButton />
        <p className="text-sm text-muted">Restoring adds what is missing and keeps the newer version of each workout. It never removes anything.</p>
      </Card>

      <SectionTitle>Rest timer</SectionTitle>
      <Card className="grid gap-4">
        <Choice label="Default rest" value={s.restSec} onChange={(restSec) => set({ restSec })} options={REST_OPTIONS.map((value) => ({ value, label: `${value} s` }))} />
        <Switch label="Start when a set is ticked" checked={s.autoRest} onChange={(autoRest) => set({ autoRest })} />
        <Switch label="Sound" hint="Only plays while Liftory is open on screen." checked={s.sound} onChange={(sound) => set({ sound })} />
        <Switch label="Vibration" hint="Not available on iPhone." checked={s.vibration} onChange={(vibration) => set({ vibration })} />
      </Card>

      <SectionTitle>Gym photos</SectionTitle>
      <Card className="grid gap-4">
        <PhotoManager />
        <Switch label="Moving background" hint="Turn off for a still photo and less battery use." checked={s.photoMotion} onChange={(photoMotion) => set({ photoMotion })} />
        <label className="block">
          <span className="mb-1 block font-semibold">Darken photos</span>
          <input type="range" min={0} max={80} step={5} defaultValue={s.photoOverlay} onChange={(e) => set({ photoOverlay: Number(e.target.value) })} className="w-full accent-accent" />
        </label>
      </Card>
      <p className="mt-8 text-center text-sm text-muted">Liftory 1.0 · Every lift tells a story.</p>
    </>
  );
}

'use client';

import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRef, useState } from 'react';
import { count, setLanguage, t, useLanguage } from '@/i18n';
import { restoreBackup, BackupError, parseBackup } from '@/lib/backup';
import { dayKey } from '@/lib/dates';
import { db } from '@/lib/db';
import { usePhotos } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import { addPhotos, swapPhotos } from '@/lib/photos';
import type { Unit } from '@/lib/types';
import { toKg } from '@/lib/units';
import { Button, Choice, IconButton } from './ui';

export function ThemeChoice() {
  const { theme = 'dark', setTheme } = useTheme();
  return (
    <Choice
      label={t('Theme')}
      value={theme}
      onChange={setTheme}
      options={[{ value: 'dark', label: t('Dark') }, { value: 'light', label: t('Light') }, { value: 'system', label: t('System') }]}
    />
  );
}

/** Each language is written in itself, so it can be found from the other one. */
export const LanguageChoice = () => (
  <Choice
    label={t('Language')}
    value={useLanguage()}
    onChange={setLanguage}
    options={[{ value: 'en', label: 'English' }, { value: 'tn', label: 'تونسي' }]}
  />
);

export const UnitChoice = ({ value, onChange }: { value: Unit; onChange: (unit: Unit) => void }) => (
  <Choice label={t('Weight unit')} value={value} onChange={onChange} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
);

export const TargetChoice = ({ value, onChange }: { value: number; onChange: (target: number) => void }) => (
  <Choice label={t('Workouts per week')} value={value} onChange={onChange} options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))} />
);

/** Saves a body weight for a day, replacing an earlier one from the same day. */
export const saveBodyWeight = (value: number, unit: Unit, day = dayKey(Date.now())) =>
  save(db.bodyWeights.put({ id: day, kg: toKg(value, unit), updatedAt: Date.now() }));

export function PhotoManager() {
  const photos = usePhotos();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="photo-input"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (!files.length) return;
          setBusy(true);
          const failed = await save(addPhotos(files));
          setBusy(false);
          if (failed?.length) toast(t('Could not read {files}. Try a JPEG or PNG.', { files: failed.join(', ') }));
        }}
      />
      {photos.length > 0 && (
        <ul className="mb-3 grid grid-cols-1 gap-3">
          {photos.map((p, i) => (
            <li key={p.id} className="flex gap-3 rounded-2xl bg-raised p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob */}
              <img src={p.url} alt={t('Gym photo {n}', { n: i + 1 })} className="h-28 w-20 shrink-0 rounded-xl object-cover" style={{ objectPosition: `${p.x}% ${p.y}%` }} />
              <div className="min-w-0 flex-1">
                {(['x', 'y'] as const).map((axis) => (
                  <label key={axis} className="flex min-h-9 items-center gap-2 text-sm">
                    <span className="w-16 shrink-0">{axis === 'x' ? t('Sideways') : t('Up/down')}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      defaultValue={p[axis]}
                      onChange={(e) => save(db.photos.update(p.id, { [axis]: Number(e.target.value) }))}
                      className="w-0 min-w-0 flex-1 accent-accent"
                    />
                  </label>
                ))}
                <div className="flex justify-end">
                  <IconButton label={t('Move photo {n} earlier', { n: i + 1 })} disabled={i === 0} onClick={() => save(swapPhotos(p.id, photos[i - 1]!.id))}><ArrowLeft className="rtl:-scale-x-100" aria-hidden /></IconButton>
                  <IconButton label={t('Move photo {n} later', { n: i + 1 })} disabled={i === photos.length - 1} onClick={() => save(swapPhotos(p.id, photos[i + 1]!.id))}><ArrowRight className="rtl:-scale-x-100" aria-hidden /></IconButton>
                  <IconButton
                    label={t('Remove photo {n}', { n: i + 1 })}
                    onClick={async () => {
                      const row = await db.photos.get(p.id);
                      await save(db.photos.delete(p.id));
                      if (row) toast(t('Photo removed'), () => db.photos.put(row));
                    }}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button className="w-full" disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus aria-hidden />{busy ? t('Adding…') : t('Add gym photos')}
      </Button>
      <p className="mt-2 text-sm text-muted">{t('Photos stay on this device. Nothing is uploaded.')}</p>
    </div>
  );
}

export function RestoreButton({ look }: { look?: 'plain' | 'glass' }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="restore-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setError('');
          try {
            const n = await save(restoreBackup(parseBackup(await file.text())));
            if (n) toast(t('Restored {workouts}, {routines} and {weights}', {
                workouts: count(n.workouts, 'workout'), routines: count(n.routines, 'routine'), weights: count(n.bodyWeights, 'body weight'),
              }));
          } catch (problem) {
            setError(problem instanceof BackupError ? problem.message : t('This file could not be read.'));
          }
        }}
      />
      <Button look={look} className="w-full" onClick={() => input.current?.click()}>{t('Restore from a backup')}</Button>
      <p role="alert" className="mt-2 text-danger empty:hidden">{error}</p>
    </div>
  );
}

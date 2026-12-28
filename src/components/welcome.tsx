'use client';

import { Languages } from 'lucide-react';
import { useState } from 'react';
import { setLanguage, t, useLanguage } from '@/i18n';
import { saveSettings } from '@/lib/db';
import { useAppData, useNeedsInstall } from '@/lib/hooks';
import { save } from '@/lib/notify';
import { parseDecimal } from '@/lib/units';
import { Wordmark } from './logo';
import { PhotoManager, RestoreButton, saveBodyWeight, TargetChoice, ThemeChoice, UnitChoice } from './preferences';
import { Button, Card, Field, inputClass, rich } from './ui';

export function Welcome() {
  const [step, setStep] = useState<'hero' | 'setup'>('hero');
  const needsInstall = useNeedsInstall();
  const language = useLanguage();

  if (step === 'setup') return <Setup />;
  return (
    <main className="dark glow relative isolate flex min-h-dvh flex-col justify-between gap-6 overflow-hidden p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-text">
      <div className="flex items-center justify-between gap-3">
        <Wordmark className="text-3xl" />
        <Button look="glass" lang={language === 'en' ? 'ar-TN' : 'en'} onClick={() => setLanguage(language === 'en' ? 'tn' : 'en')}>
          <Languages className="size-5" aria-hidden />{language === 'en' ? 'تونسي' : 'English'}
        </Button>
      </div>
      <GlassBarbell />
      <div className="mx-auto w-full max-w-md">
        <h1 className="headline text-[clamp(2.75rem,14vw,4.25rem)] leading-[1.02]! rtl:leading-tight!">{t('Build your strongest self')}</h1>
        <p className="mt-4 mb-6 text-lg">{t('Every lift tells a story. Log yours, even without a signal.')}</p>
        {needsInstall && (
          <p className="mb-4 rounded-2xl glass p-3">
            {rich(t('On iPhone, first tap Share, then **Add to Home Screen**, and open Liftory from there. Safari can clear the data of sites that are not on the Home Screen, and the two do not share data.'))}
          </p>
        )}
        <div className="grid gap-2">
          <Button look="primary" className="text-lg" onClick={() => { setStep('setup'); scrollTo(0, 0); }}>{t('Get started')}</Button>
          <RestoreButton look="glass" />
        </div>
      </div>
    </main>
  );
}

/** A loaded barbell in the three colors of the app. */
function GlassBarbell() {
  const plates = [[96, 62, 40, '#00eaff'], [142, 84, 30, '#c8ff00'], [178, 110, 20, '#ff7a1a']] as const;
  return (
    <svg viewBox="0 0 400 260" className="mx-auto min-h-0 w-full max-w-md flex-1 overflow-visible" aria-hidden>
      <rect x="-400" y="125" width="1200" height="10" rx="5" fill="#fff" opacity="0.75" />
      {[0, 1].map((side) => (
        <g key={side} transform={side ? 'translate(400 0) scale(-1 1)' : undefined}>
          {plates.map(([x, y, width, color]) => (
            <rect key={x} x={x - 70} y={y - 40} width={width} height={260 - 2 * (y - 40)} rx="14" fill={color} fillOpacity="0.85" stroke="#fff" strokeOpacity="0.4" />
          ))}
        </g>
      ))}
    </svg>
  );
}

function Setup() {
  const { settings } = useAppData();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState(settings.unit);
  const [target, setTarget] = useState(settings.weeklyTarget);
  const [weight, setWeight] = useState('');
  const [error, setError] = useState('');

  async function finish(skip: boolean) {
    const value = skip || !weight.trim() ? null : parseDecimal(weight);
    if (!skip && weight.trim() && !value) {
      setError(t('Enter a number such as 72.5, or leave it empty.'));
      return;
    }
    if (value) await saveBodyWeight(value, unit);
    // Asks the browser not to clear this data when space runs low. It may say no.
    void navigator.storage?.persist?.();
    await save(saveSettings(skip ? { onboarded: true } : { onboarded: true, name: name.trim(), unit, weeklyTarget: target }));
    scrollTo(0, 0);
  }

  return (
    <main className="mx-auto max-w-lg px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="headline text-4xl">{t('Make it yours')}</h1>
        <Button look="ghost" onClick={() => finish(true)}>{t('Skip')}</Button>
      </div>
      <form className="grid grid-cols-1 gap-4" onSubmit={(e) => { e.preventDefault(); void finish(false); }}>
        <Card className="grid grid-cols-1 gap-5">
          <Field label={t('Name (optional)')}>
            <input value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <UnitChoice value={unit} onChange={setUnit} />
          <TargetChoice value={target} onChange={setTarget} />
          <Field label={t('Body weight in {unit} (optional)', { unit })}>
            <input value={weight} inputMode="decimal" autoComplete="off" onChange={(e) => setWeight(e.target.value)} className={inputClass} aria-invalid={!!error || undefined} />
          </Field>
          <p role="alert" className="-mt-4 text-danger empty:hidden">{error}</p>
          <ThemeChoice />
        </Card>
        <Card>
          <h2 className="mb-1 font-semibold">{t('Gym photos (optional)')}</h2>
          <p className="mb-3 text-muted">{t('They fill the top of Home and Profile.')}</p>
          <PhotoManager />
        </Card>
        <p className="px-1 text-sm text-muted">
          {t('Everything you log is saved only on this device. Clearing browser data or losing the device erases it, so export a backup now and then from Profile.')}
        </p>
        <Button look="primary" type="submit" className="text-lg">{t('Start lifting')}</Button>
      </form>
    </main>
  );
}

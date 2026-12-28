'use client';

import { useState } from 'react';
import { t } from '@/i18n';
import { dayKey } from '@/lib/dates';
import { useAppData, useNow } from '@/lib/hooks';
import { toast } from '@/lib/notify';
import { parseDecimal } from '@/lib/units';
import { saveBodyWeight } from './preferences';
import { Button, Field, inputClass } from './ui';

export function BodyWeightForm({ onSaved }: { onSaved: () => void }) {
  const { unit } = useAppData().settings;
  const today = dayKey(useNow(60_000));
  const [day, setDay] = useState(today);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const value = parseDecimal(text);
        if (!value || value > 1000) return setError(t('Enter a number such as 72.5.'));
        if (!day || day > today) return setError(t('Choose today or an earlier day.'));
        if (await saveBodyWeight(value, unit, day)) {
          toast(t('Body weight saved'));
          onSaved();
        }
      }}
    >
      <Field label={t('Weight in {unit}', { unit })}>
        <input value={text} inputMode="decimal" autoComplete="off" onChange={(e) => setText(e.target.value)} className={inputClass} />
      </Field>
      <Field label={t('Day')} hint={t('One entry per day. Saving again replaces it.')}>
        <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className={inputClass} />
      </Field>
      <p role="alert" className="text-danger empty:hidden">{error}</p>
      <Button look="primary" type="submit">{t('Save')}</Button>
    </form>
  );
}

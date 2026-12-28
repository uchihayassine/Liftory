'use client';

import { useState } from 'react';
import { t, type Text } from '@/i18n';
import { metricSeries, type Metric } from '@/lib/calc';
import { DAY_MS } from '@/lib/dates';
import { useAppData, useNow } from '@/lib/hooks';
import type { Kind } from '@/lib/types';
import { fromKg } from '@/lib/units';
import { TrendChart } from './trend-chart';
import { Choice, Empty } from './ui';

const METRICS: { value: Metric; label: Text; title: Text }[] = [
  { value: 'load', label: 'Heaviest', title: 'Heaviest set' },
  { value: 'e1rm', label: 'Est. 1RM', title: 'Estimated one-rep max' },
  { value: 'volume', label: 'Volume', title: 'Volume' },
];
const RANGES: { value: number; label: Text }[] = [
  { value: 30, label: '30 days' }, { value: 90, label: '90 days' }, { value: 365, label: '1 year' }, { value: 0, label: 'All' },
];

export function StrengthChart({ exerciseId, kind, perHand }: { exerciseId: string; kind: Kind; perHand: boolean }) {
  const { sessions, settings: { unit } } = useAppData();
  const now = useNow(60_000);
  const [picked, setMetric] = useState<Metric>('load');
  const [days, setDays] = useState(90);

  // Volume and one-rep maximum only make sense for the weight actually lifted.
  const metric: Metric = kind === 'weighted' ? picked : 'reps';
  const points = metricSeries(sessions, exerciseId, metric, days ? now - days * DAY_MS : 0);
  const title = metric === 'reps' ? t('Most reps in a set') : t(METRICS.find((m) => m.value === metric)!.title);
  const suffix = perHand && metric !== 'volume' ? t('{unit} per hand', { unit }) : unit;

  return (
    <div className="grid gap-4">
      {kind === 'weighted' && <Choice label={t('Show')} value={picked} onChange={setMetric} options={METRICS.map((m) => ({ value: m.value, label: t(m.label) }))} />}
      <Choice label={t('Period')} value={days} onChange={setDays} options={RANGES.map((r) => ({ value: r.value, label: t(r.label) }))} />
      {points.length ? (
        <TrendChart
          title={title}
          unit={metric === 'reps' ? t('reps') : suffix}
          points={metric === 'reps' ? points : points.map((p) => ({ ...p, value: fromKg(p.value, unit) }))}
        />
      ) : (
        <Empty title={t('Nothing in this period')}>
          {metric === 'e1rm' ? t('Estimates need a set of 1 to 10 reps.') : t('Log this exercise or choose a longer period.')}
        </Empty>
      )}
      {metric === 'e1rm' && (
        <p className="text-sm text-muted">{t('An estimate, not a tested maximum. Epley method: load × (1 + reps ÷ 30) for 2 to 10 reps, or the actual weight for a single.')}</p>
      )}
      {metric === 'volume' && (
        <p className="text-sm text-muted">{t('Load × reps over completed sets, without warm-ups.')}{perHand && ` ${t('Both hands are counted.')}`}</p>
      )}
    </div>
  );
}

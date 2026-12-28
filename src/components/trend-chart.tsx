'use client';

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { isolate, t } from '@/i18n';
import { formatDate, formatShortDate } from '@/lib/dates';
import { useMediaQuery } from '@/lib/hooks';
import { formatNumber } from '@/lib/units';

export interface Point { time: number; value: number }

/** One measure over time, with a table of the same numbers underneath. */
export function TrendChart({ title, unit, points }: { title: string; unit: string; points: Point[] }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const range = t('{from} to {to}', { from: formatDate(points[0]!.time), to: formatDate(points.at(-1)!.time) });
  return (
    <figure>
      <figcaption className="mb-2">
        <span className="block font-bold">{title} ({unit})</span>
        <span className="block text-sm text-muted">{range}</span>
      </figcaption>
      <div dir="ltr" className="h-56" role="img" aria-label={t('{title}, {range}. The numbers are in the table below.', { title, range })}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatShortDate}
              minTickGap={32} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} padding={{ left: 8, right: 8 }}
            />
            <YAxis
              width={48} domain={['auto', 'auto']} tickFormatter={(v: number) => formatNumber(v, 1)}
              tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)' }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as Point | undefined;
                return active && point ? (
                  <div className="rounded-xl border border-line bg-panel px-3 py-2 text-sm shadow-lg">
                    <strong className="block">{isolate(`${formatNumber(point.value, 1)} ${unit}`)}</strong>
                    <span className="text-muted">{formatDate(point.time)}</span>
                  </div>
                ) : null;
              }}
            />
            <Line
              dataKey="value" stroke="var(--data)" strokeWidth={2} isAnimationActive={!reduced}
              dot={points.length <= 40 ? { r: 4, fill: 'var(--data)', stroke: 'var(--panel)', strokeWidth: 2 } : false}
              activeDot={{ r: 6, fill: 'var(--data)', stroke: 'var(--panel)', strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2">
        <summary className="min-h-11 content-center font-semibold text-accent">{t('Show as table')}</summary>
        <table className="w-full text-start">
          <thead><tr className="text-sm text-muted"><th>{t('Date')}</th><th className="text-end">{unit}</th></tr></thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.time} className="border-t border-line">
                <td className="py-2">{formatDate(p.time)}</td>
                <td className="text-end tabular-nums">{formatNumber(p.value, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

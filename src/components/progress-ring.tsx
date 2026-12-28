import { t } from '@/i18n';
export function ProgressRing({ value, target }: { value: number; target: number }) {
  const r = 45;
  const length = 2 * Math.PI * r;
  const share = Math.min(1, value / target);
  return (
    <div className="relative size-30 shrink-0" role="img" aria-label={t('{value} of {target} workouts this week', { value, target })}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" className="stroke-raised" />
        {share > 0 && (
          <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - share)} className="stroke-data transition-[stroke-dashoffset] duration-700" />
        )}
      </svg>
      <span className="absolute inset-0 grid place-content-center text-center">
        <bdi className="headline text-4xl">{value}/{target}</bdi>
        <span className="text-xs text-muted">{t('This week')}</span>
      </span>
    </div>
  );
}

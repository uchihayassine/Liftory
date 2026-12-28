import { t } from '@/i18n';
import { formatNumber, withKcal } from '@/lib/units';

/** Calories of one day, against the daily goal when there is one. */
export function CalorieBar({ kcal, goal }: { kcal: number; goal: number | null }) {
  const left = (goal ?? 0) - kcal;
  return (
    <>
      <p className="headline text-4xl" data-testid="day-kcal"><bdi>{formatNumber(kcal, 0)} <span className="text-lg">kcal</span></bdi></p>
      {goal !== null && (
        <>
          <span className="mt-3 block h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden>
            <span className="block h-full rounded-full bg-data transition-[width] duration-700" style={{ width: `${Math.min(100, (kcal / goal) * 100)}%` }} />
          </span>
          <p className="mt-2 text-sm text-muted">
            {left >= 0 ? t('{left} left of {goal}', { left: withKcal(left), goal: withKcal(goal) }) : t('{over} over {goal}', { over: withKcal(-left), goal: withKcal(goal) })}
          </p>
        </>
      )}
    </>
  );
}

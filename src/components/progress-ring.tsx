export function ProgressRing({ value, target }: { value: number; target: number }) {
  const r = 45;
  const length = 2 * Math.PI * r;
  const share = Math.min(1, value / target);
  return (
    <div className="relative size-30 shrink-0" role="img" aria-label={`${value} of ${target} workouts this week`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" className="stroke-raised" />
        {share > 0 && (
          <circle cx="50" cy="50" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - share)} className="stroke-accent transition-[stroke-dashoffset] duration-700" />
        )}
      </svg>
      <span className="absolute inset-0 grid place-content-center text-center">
        <span className="headline text-4xl">{value}/{target}</span>
        <span className="text-xs text-muted">This week</span>
      </span>
    </div>
  );
}

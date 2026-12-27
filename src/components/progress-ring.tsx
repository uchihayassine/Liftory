export function ProgressRing({ value, target }: { value: number; target: number }) {
  const r = 42;
  const length = 2 * Math.PI * r;
  const share = Math.min(1, value / target);
  return (
    <div className="relative size-28 shrink-0" role="img" aria-label={`${value} of ${target} workouts this week`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--ring-from)" />
            <stop offset="1" stopColor="var(--ring-to)" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="11" className="stroke-raised" />
        {share > 0 && (
          <circle cx="50" cy="50" r={r} fill="none" strokeWidth="11" strokeLinecap="round" stroke="url(#ring)" strokeDasharray={length} strokeDashoffset={length * (1 - share)} className="transition-[stroke-dashoffset] duration-700" />
        )}
      </svg>
      <span className="absolute inset-0 grid place-content-center text-center">
        <span className="headline text-3xl">{value}/{target}</span>
      </span>
    </div>
  );
}

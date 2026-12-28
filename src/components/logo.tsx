/** An L whose base turns into a rising line. */
export const LogoMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M15 9v44h14l9-14 7 6 9-18" />
  </svg>
);

export const Wordmark = ({ className }: { className?: string }) => (
  <span dir="ltr" className={`headline inline-flex items-center gap-2 ${className ?? ''}`}>
    <LogoMark className="h-[1.1em]" />
    liftory.
  </span>
);

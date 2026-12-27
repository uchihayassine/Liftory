'use client';

import { useEffect, useState } from 'react';
import { useMediaQuery, usePageVisible, usePhotos } from '@/lib/hooks';
import type { Settings } from '@/lib/types';
import { cx } from './ui';

const PHOTO_MS = 7000;

/** The owner's photos, slowly crossfading. A drawn barbell shows when there are none, or none load. */
export function GymBackground({ settings, scrim }: {
  settings: Pick<Settings, 'photoOverlay' | 'photoMotion' | 'photoMono'>;
  /** Darkens the lower part so that white text on it stays readable. */
  scrim?: boolean;
}) {
  const all = usePhotos();
  const [broken, setBroken] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const visible = usePageVisible();

  const photos = all.filter((p) => !broken.includes(p.id));
  const moving = settings.photoMotion && !reduced;
  const cycling = moving && visible && photos.length > 1;

  useEffect(() => {
    if (!cycling) return;
    const timer = setInterval(() => setTurn((t) => t + 1), PHOTO_MS);
    return () => clearInterval(timer);
  }, [cycling]);

  const current = photos.length ? turn % photos.length : 0;

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#a4aaa7]" aria-hidden data-testid="gym-background">
      {!photos.length && <Barbell className={scrim ? 'h-3/5' : 'h-full'} />}
      {photos.map((photo, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- local blob, nothing for next/image to optimize
        <img
          key={photo.id}
          src={photo.url}
          alt=""
          onError={() => setBroken((b) => [...b, photo.id])}
          className={cx(
            'absolute inset-0 size-full object-cover transition-opacity duration-[1400ms]',
            i === current ? 'opacity-100' : 'opacity-0',
            settings.photoMono && 'contrast-105 grayscale',
            moving && 'drift',
          )}
          style={{ objectPosition: `${photo.x}% ${photo.y}%`, animationPlayState: visible ? 'running' : 'paused' }}
        />
      ))}
      {photos.length > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: settings.photoOverlay / 100 }} />}
      {/* Keeps the phone's own clock and battery readable. */}
      <div className="absolute inset-x-0 top-0 h-20 bg-linear-to-b from-black/45 to-transparent" />
      {scrim && <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-ink via-ink/80 to-transparent" />}
    </div>
  );
}

/** A loaded barbell on a studio floor. */
function Barbell({ className }: { className: string }) {
  const side = (
    <>
      <rect x="86" y="196" width="26" height="8" fill="#8d9492" />
      <rect x="28" y="88" width="24" height="224" rx="7" fill="#151717" />
      <rect x="28" y="88" width="7" height="224" rx="3.5" fill="#3a403e" />
      <rect x="54" y="100" width="20" height="200" rx="6" fill="#19dba6" />
      <rect x="54" y="100" width="6" height="200" rx="3" fill="#7af0cf" />
      <rect x="76" y="134" width="14" height="132" rx="5" fill="#262a29" />
      <rect x="8" y="193" width="20" height="14" rx="3" fill="#a9afad" />
      <rect x="92" y="186" width="9" height="28" rx="3" fill="#151717" />
    </>
  );
  return (
    <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" className={cx('absolute inset-x-0 top-0 w-full', className)}>
      <defs>
        <linearGradient id="wall" x2="0" y2="1"><stop stopColor="#b9bebc" /><stop offset="1" stopColor="#dfe2e0" /></linearGradient>
        <linearGradient id="bar" x2="0" y2="1"><stop stopColor="#eef0ef" /><stop offset="1" stopColor="#6d7472" /></linearGradient>
      </defs>
      <rect width="400" height="400" fill="url(#wall)" />
      <rect y="306" width="400" height="94" fill="#a4aaa7" />
      <ellipse cx="62" cy="313" rx="58" ry="7" fill="#7d8481" />
      <ellipse cx="338" cy="313" rx="58" ry="7" fill="#7d8481" />
      <rect x="100" y="195" width="200" height="10" fill="url(#bar)" />
      {side}
      <g transform="translate(400 0) scale(-1 1)">{side}</g>
    </svg>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useMediaQuery, usePageVisible, usePhotos } from '@/lib/hooks';
import type { Settings } from '@/lib/types';
import { LogoMark } from './logo';
import { cx } from './ui';

const PHOTO_MS = 7000;

/** The owner's photos, slowly crossfading. A brand gradient shows when there are none, or none load. */
export function GymBackground({ settings }: { settings: Pick<Settings, 'photoOverlay' | 'photoMotion'> }) {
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
    <div className="brand-gradient absolute inset-0 overflow-hidden" aria-hidden data-testid="gym-background">
      {!photos.length && <LogoMark className="absolute -top-[4%] -right-[12%] h-[85%] text-white/55" />}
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
            moving && 'drift',
          )}
          style={{ objectPosition: `${photo.x}% ${photo.y}%`, animationPlayState: visible ? 'running' : 'paused' }}
        />
      ))}
      {photos.length > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: settings.photoOverlay / 100 }} />}
      {/* Keeps the text at the bottom readable over any photo. */}
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-ink via-ink/80 to-transparent" />
    </div>
  );
}

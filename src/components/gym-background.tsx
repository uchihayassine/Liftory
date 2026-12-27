'use client';

import { useEffect, useState } from 'react';
import { useMediaQuery, usePageVisible, usePhotos } from '@/lib/hooks';
import type { Settings } from '@/lib/types';
import { cx } from './ui';

const PHOTO_MS = 7000;

/** The owner's photos, slowly crossfading. Nothing shows when none of them load. */
export function GymBackground({ settings }: { settings: Pick<Settings, 'photoOverlay' | 'photoMotion' | 'photoMono'> }) {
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
    <div className="absolute inset-0 overflow-hidden" aria-hidden data-testid="gym-background">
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
      {/* Keeps the greeting and the phone's own clock readable on any photo. */}
      <div className="absolute inset-x-0 top-0 h-36 bg-linear-to-b from-black/75 via-black/60 to-transparent" />
    </div>
  );
}

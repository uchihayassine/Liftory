import type { ReactNode } from 'react';
import { useAppData } from '@/lib/hooks';
import { GymBackground } from './gym-background';

/** The top of a page: the owner's photo fading into the page with the title over its lower part, or just the title. */
export function PhotoTop({ header, children }: { header?: ReactNode; children: ReactNode }) {
  const { settings, hasPhotos } = useAppData();
  if (!hasPhotos) return <>{header}<div className={header ? 'mt-10' : 'mt-4'}>{children}</div></>;
  return (
    <>
      <div className="photo-fade absolute inset-x-0 top-0 -z-10 h-[66svh] lg:start-60"><GymBackground settings={settings} /></div>
      {/* The title starts where the photo has faded enough to read text on it. */}
      <div className="min-h-[calc(41svh-max(1rem,env(safe-area-inset-top)))] text-white">{header}</div>
      {children}
    </>
  );
}

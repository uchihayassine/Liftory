import type { ReactNode } from 'react';
import type { Settings } from '@/lib/types';
import { GymBackground } from './gym-background';

/** A photo filling the top of the screen, edge to edge on phones, with the page overlapping it. */
export const PhotoTop = ({ settings, children, panel }: { settings: Settings; children?: ReactNode; panel: ReactNode }) => (
  <>
    <div className="relative isolate -mx-4 -mt-[max(1rem,env(safe-area-inset-top))] grid h-[clamp(17rem,46dvh,26rem)] content-end justify-items-center pb-12 lg:mx-0 lg:mt-0 lg:overflow-hidden lg:rounded-t-[30px]">
      <div className="absolute inset-0 -z-10"><GymBackground settings={settings} /></div>
      {children}
    </div>
    <div className="relative -mx-4 -mt-7 rounded-t-[30px] bg-bg px-4 pt-6 lg:mx-0 lg:px-0">{panel}</div>
  </>
);

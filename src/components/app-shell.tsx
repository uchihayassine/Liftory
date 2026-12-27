'use client';

import { CalendarDays, Dumbbell, House, Play, TrendingUp, TriangleAlert, UserRound } from 'lucide-react';
import { ThemeProvider } from 'next-themes';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useEffect, type ReactNode } from 'react';
import { AppDataContext, useActive, useLoadAppData } from '@/lib/hooks';
import { dismissToast, save, useNotices } from '@/lib/notify';
import { LogoMark, Wordmark } from './logo';
import { RestTimer } from './rest-timer';
import { StartWorkoutProvider } from './start-workout';
import { cx } from './ui';
import { Welcome } from './welcome';

const NAV = [
  { href: '/', label: 'Home', icon: House },
  { href: '/history', label: 'History', icon: CalendarDays },
  { href: '/workout', label: 'Workout', icon: Dumbbell },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

export function AppShell({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker?.register('/sw.js').catch((e) => console.error('Offline support is off', e));
    }
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" storageKey="liftory-theme" disableTransitionOnChange>
      <SaveFailedBanner />
      <Loaded>{children}</Loaded>
    </ThemeProvider>
  );
}

function Loaded({ children }: { children: ReactNode }) {
  const data = useLoadAppData();
  const active = useActive();
  const path = usePathname();

  if (!data || active === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <LogoMark className="size-16 text-accent" />
      </div>
    );
  }

  return (
    <AppDataContext value={data}>
      {data.settings.onboarded ? (
        <StartWorkoutProvider>
          <Sidebar path={path} training={!!active} />
          <main className="mx-auto max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(11rem+env(safe-area-inset-bottom))] lg:ml-60 lg:px-10 lg:pt-8 lg:pb-28 xl:mx-auto">
            <Suspense>{children}</Suspense>
          </main>
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-lg gap-3 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <ToastView />
            {active?.rest && <RestTimer key={active.id} rest={active.rest} settings={data.settings} />}
            <BottomNav path={path} training={!!active} />
          </div>
        </StartWorkoutProvider>
      ) : (
        <>
          <Welcome />
          <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 mx-auto max-w-lg px-3"><ToastView /></div>
        </>
      )}
    </AppDataContext>
  );
}

const isCurrent = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

const BottomNav = ({ path, training }: { path: string; training: boolean }) => (
  <nav aria-label="Main" className="bottom-nav brand-gradient pointer-events-auto grid grid-cols-5 items-center rounded-3xl px-1 text-ink shadow-xl lg:hidden">
    {NAV.map(({ href, label, icon: Icon }) => {
      const current = isCurrent(path, href);
      if (href === '/workout') {
        return (
          <Link key={href} href={href} aria-current={current ? 'page' : undefined} aria-label={training ? 'Workout, in progress' : label} className="-mt-6 grid justify-items-center gap-0.5 pb-1.5 text-xs font-bold focus-visible:outline-ink">
            <span className="grid size-15 place-items-center rounded-full border-4 border-bg bg-ink text-mint">
              {training ? <Play className="fill-current" aria-hidden /> : <Icon aria-hidden />}
            </span>
            {training ? 'Resume' : label}
          </Link>
        );
      }
      return (
        <Link key={href} href={href} aria-current={current ? 'page' : undefined} className="grid min-h-16 content-center justify-items-center gap-0.5 text-xs font-semibold focus-visible:outline-ink">
          <span className={cx('grid h-7 w-12 place-items-center rounded-full', current && 'bg-ink text-white')}><Icon className="size-5" aria-hidden /></span>
          {label}
        </Link>
      );
    })}
  </nav>
);

const Sidebar = ({ path, training }: { path: string; training: boolean }) => (
  <nav aria-label="Main" className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-line bg-card p-4 lg:flex">
    <Wordmark className="mb-6 px-3 pt-3 text-3xl text-accent" />
    {NAV.map(({ href, label, icon: Icon }) => {
      const current = isCurrent(path, href);
      return (
        <Link key={href} href={href} aria-current={current ? 'page' : undefined} className={cx('flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold', current ? 'brand-gradient text-ink' : 'hover:bg-raised')}>
          <Icon aria-hidden />
          {href === '/workout' && training ? 'Resume workout' : label}
        </Link>
      );
    })}
  </nav>
);

function ToastView() {
  const { toast } = useNotices();
  return (
    <div role="status" className="empty:hidden">
      {toast && (
        <div key={toast.id} className="sheet pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-text px-4 py-1.5 text-bg shadow-xl">
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" className="min-h-11 px-2 font-bold underline" onClick={() => { dismissToast(); void save(Promise.resolve(toast.undo?.())); }}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SaveFailedBanner() {
  const { saveFailed } = useNotices();
  if (!saveFailed) return null;
  return (
    <p role="alert" className="sticky top-0 z-60 flex items-center gap-3 bg-[#b3261e] px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] font-semibold text-white">
      <TriangleAlert className="shrink-0" aria-hidden />{saveFailed}
    </p>
  );
}

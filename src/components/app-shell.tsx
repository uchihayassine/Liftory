'use client';

import { CalendarDays, Dumbbell, House, Play, TrendingUp, TriangleAlert, UserRound, type LucideIcon } from 'lucide-react';
import { ThemeProvider } from 'next-themes';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Direction } from 'radix-ui';
import { Fragment, Suspense, useEffect, type ReactNode } from 'react';
import { direction, loadLanguage, t, useLanguage, type Text } from '@/i18n';
import { AppDataContext, useActive, useLoadAppData } from '@/lib/hooks';
import { dismissToast, save, useNotices } from '@/lib/notify';
import { syncStrava } from '@/lib/strava';
import { startUpdates } from '@/lib/updates';
import { LogoMark, Wordmark } from './logo';
import { RestTimer } from './rest-timer';
import { StartWorkoutProvider } from './start-workout';
import { cx } from './ui';
import { Welcome } from './welcome';

const NAV: { href: string; label: Text; icon: LucideIcon }[] = [
  { href: '/', label: 'Home', icon: House },
  { href: '/history', label: 'History', icon: CalendarDays },
  { href: '/workout', label: 'Workout', icon: Dumbbell },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

export function AppShell({ children }: { children: ReactNode }) {
  const language = useLanguage();
  useEffect(() => {
    loadLanguage();
    startUpdates();
    const sync = () => {
      if (!document.hidden) syncStrava().catch(console.error);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" storageKey="liftory-theme" disableTransitionOnChange>
      <Direction.Provider dir={direction()}>
        {/* A new language draws every screen again. Nothing is lost: all edits are already saved. */}
        <Fragment key={language}>
          <SaveFailedBanner />
          <Loaded>{children}</Loaded>
        </Fragment>
      </Direction.Provider>
    </ThemeProvider>
  );
}

function Loaded({ children }: { children: ReactNode }) {
  const data = useLoadAppData();
  const active = useActive();
  const path = usePathname();

  const backdrop = <div aria-hidden className={cx('fixed inset-0 -z-20', path === '/' ? 'glow' : 'glow-calm')} />;

  if (!data || active === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label={t('Loading')}>
        {backdrop}
        <LogoMark className="size-16 text-accent" />
      </div>
    );
  }

  return (
    <AppDataContext value={data}>
      {backdrop}
      {data.settings.onboarded ? (
        <StartWorkoutProvider>
          <Sidebar path={path} training={!!active} />
          <main className="mx-auto max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(11rem+env(safe-area-inset-bottom))] lg:ms-60 lg:px-10 lg:pt-8 lg:pb-28 xl:mx-auto">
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
  <nav aria-label={t('Main')} className="bottom-nav pointer-events-auto flex justify-between glass-bar rounded-full p-1.5 shadow-xl lg:hidden">
    {NAV.map(({ href, label, icon: Icon }) => {
      const current = isCurrent(path, href);
      const resume = href === '/workout' && training;
      return (
        <Link
          key={href}
          href={href}
          aria-current={current ? 'page' : undefined}
          aria-label={resume ? t('Workout, in progress') : t(label)}
          className={cx('grid size-13 place-items-center rounded-full', current ? 'bg-primary text-on-primary' : resume ? 'border-2 border-accent text-accent' : 'text-muted')}
        >
          {resume ? <Play className="ms-0.5 fill-current" aria-hidden /> : <Icon aria-hidden />}
        </Link>
      );
    })}
  </nav>
);

const Sidebar = ({ path, training }: { path: string; training: boolean }) => (
  <nav aria-label={t('Main')} className="fixed inset-y-0 start-0 hidden w-60 flex-col gap-1 glass-bar border-y-0 border-s-0 p-4 lg:flex">
    <Wordmark className="mb-6 px-3 pt-3 text-3xl text-accent" />
    {NAV.map(({ href, label, icon: Icon }) => {
      const current = isCurrent(path, href);
      return (
        <Link key={href} href={href} aria-current={current ? 'page' : undefined} className={cx('flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold', current ? 'bg-primary text-on-primary' : 'hover:bg-raised')}>
          <Icon aria-hidden />
          {href === '/workout' && training ? t('Resume workout') : t(label)}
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
              {t('Undo')}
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

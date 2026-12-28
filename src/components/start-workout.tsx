'use client';

import { useRouter } from 'next/navigation';
import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import { t } from '@/i18n';
import { discardActive, startSession } from '@/lib/db';
import { save } from '@/lib/notify';
import type { Session } from '@/lib/types';
import { Button, Sheet } from './ui';

const StartContext = createContext<(session: Session) => void>(() => {});
/** Starts a workout and opens it. Asks first when another one is still in progress. */
export const useStartWorkout = () => use(StartContext);

export function StartWorkoutProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [blocked, setBlocked] = useState<Session | null>(null);

  const start = useCallback(async (session: Session) => {
    // Restart the clock: the session may have waited behind the question below.
    const started = await save(startSession({ ...session, startedAt: Date.now() }));
    if (started) {
      router.push('/workout');
      scrollTo(0, 0);
    } else if (started === false) setBlocked(session);
  }, [router]);

  return (
    <StartContext value={start}>
      {children}
      <Sheet open={!!blocked} onClose={() => setBlocked(null)} title={t('A workout is in progress')}>
        <p className="mb-5 text-muted">{t('Finish it first, or discard it. Discarding deletes the sets logged in it.')}</p>
        <div className="grid gap-2">
          <Button look="primary" onClick={() => { setBlocked(null); router.push('/workout'); }}>{t('Resume current workout')}</Button>
          <Button
            look="danger"
            onClick={async () => {
              const next = blocked!;
              setBlocked(null);
              await save(discardActive());
              await start(next);
            }}
          >
            {t('Discard it and start new')}
          </Button>
        </div>
      </Sheet>
    </StartContext>
  );
}

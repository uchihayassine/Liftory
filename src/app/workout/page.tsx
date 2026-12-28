'use client';

import { CalendarDays, Copy, MoreVertical, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { MenuItem, SessionEditor } from '@/components/session-editor';
import { useStartWorkout } from '@/components/start-workout';
import { Button, Card, ConfirmSheet, Empty, Field, IconButton, inputClass, LinkButton, LiveText, PageHeader, rich, SectionTitle, Sheet } from '@/components/ui';
import { count, t } from '@/i18n';
import { PROGRAMS, routinesFromProgram } from '@/data/templates';
import { activeMs, estimateMinutes } from '@/lib/calc';
import { formatClock, WEEK_ORDER, weekdayName } from '@/lib/dates';
import { createRoutine, db, discardActive, duplicateRoutine, editActive, finishActive, sessionEmpty, sessionFromRoutine } from '@/lib/db';
import { useActive, useAppData, useNow } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { Routine, Session } from '@/lib/types';

export default function WorkoutPage() {
  const active = useActive();
  if (active === undefined) return null;
  return active ? <Logger key={active.id} session={active} /> : <StartScreen />;
}

function Logger({ session }: { session: Session }) {
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const sets = session.exercises.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;
  const open = sets.length - done;

  return (
    <>
      <header className="glass-bar sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 -mx-1.5 mb-4 flex items-center gap-2 rounded-full p-1.5">
        <Elapsed session={session} />
        <span className="flex-1 text-end text-sm text-muted">{t('{done} of {sets}', { done, sets: count(sets.length, 'set') })}</span>
        <Button look="primary" className="px-6" onClick={() => setFinishing(true)}>{t('Finish')}</Button>
      </header>
      <h1 className="sr-only">{t('Workout in progress')}</h1>
      <LiveText
        aria-label={t('Workout name')}
        value={session.name}
        maxLength={80}
        onSave={(name) => save(editActive((s) => { s.name = name.trim() || t('Workout'); }))}
        className="mb-3 border-transparent! bg-transparent! px-1! text-lg font-semibold text-muted"
      />
      <SessionEditor session={session} mutate={editActive} live />
      <Button look="danger" className="mt-6 w-full" onClick={() => setDiscarding(true)}><Trash2 aria-hidden />{t('Discard workout')}</Button>

      {done ? (
        <ConfirmSheet
          open={finishing}
          onClose={() => setFinishing(false)}
          title={t('Finish workout?')}
          body={<>
            {open > 0 && <>{rich(t('**{sets}** and will be left out.', { sets: count(open, 'set not ticked') }))} </>}
            {t('{sets} will be saved.', { sets: count(done, 'completed set') })}
          </>}
          action={t('Finish and save')}
          onConfirm={async () => {
            const id = await save(finishActive());
            if (id) router.replace(`/history/session?id=${id}&saved=1`);
          }}
        />
      ) : (
        <Sheet open={finishing} onClose={() => setFinishing(false)} title={t('Nothing to save yet')}>
          <p className="mb-5 text-muted">{t('Tick at least one set to save this workout, or discard it.')}</p>
          <Button look="primary" onClick={() => setFinishing(false)}>{t('Keep training')}</Button>
        </Sheet>
      )}
      <ConfirmSheet
        open={discarding}
        onClose={() => setDiscarding(false)}
        title={t('Discard workout?')}
        body={done ? t('This deletes {sets}. It cannot be undone.', { sets: count(done, 'completed set') }) : t('Nothing will be saved.')}
        action={t('Discard workout')}
        danger
        onConfirm={async () => {
          await save(discardActive());
          scrollTo(0, 0);
        }}
      />
    </>
  );
}

function Elapsed({ session }: { session: Session }) {
  const now = useNow(1000);
  const paused = session.pausedAt !== null;
  return (
    <div className="flex items-center gap-1">
      <IconButton
        label={paused ? t('Resume workout clock') : t('Pause workout clock')}
        className="bg-raised"
        onClick={() => save(editActive((s) => {
          if (s.pausedAt === null) s.pausedAt = Date.now();
          else {
            s.pausedMs += Date.now() - s.pausedAt;
            s.pausedAt = null;
          }
        }))}
      >
        {paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}
      </IconButton>
      <span className="headline ms-1.5 text-3xl tabular-nums" data-testid="elapsed">{formatClock(activeMs(session, now))}</span>
      {paused && <span className="text-sm text-muted">{t('Paused')}</span>}
    </div>
  );
}

function StartScreen() {
  const { routines } = useAppData();
  const start = useStartWorkout();
  const router = useRouter();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [templates, setTemplates] = useState(false);

  return (
    <>
      <PageHeader title={t('Workout')} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button look="primary" className="text-lg" onClick={() => start(sessionEmpty())}><Play className="fill-current" aria-hidden />{t('Empty workout')}</Button>
        <LinkButton href="/exercises">{t('Exercise library')}</LinkButton>
      </div>

      <SectionTitle action={<Button look="ghost" className="px-2" onClick={() => setNaming(true)}><Plus className="size-5" aria-hidden />{t('New routine')}</Button>}>
        {t('Your routines')}
      </SectionTitle>
      {routines.length ? (
        <ul className="grid gap-3">{routines.map((r) => <li key={r.id}><RoutineCard routine={r} /></li>)}</ul>
      ) : (
        <Empty title={t('No routines yet')}>{t('Create your own, or start from a template and change it.')}</Empty>
      )}
      <Button className="mt-3 w-full" onClick={() => setTemplates(true)}>{t('Browse templates')}</Button>

      <Sheet open={naming} onClose={() => setNaming(false)} title={t('New routine')}>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const id = await save(createRoutine(name.trim() || t('New routine')));
            if (id) router.push(`/routines/edit?id=${id}`);
          }}
        >
          <Field label={t('Name')}><input value={name} maxLength={80} placeholder={t('Push Day')} onChange={(e) => setName(e.target.value)} className={inputClass} /></Field>
          <Button look="primary" type="submit">{t('Create routine')}</Button>
        </form>
      </Sheet>
      <Sheet open={templates} onClose={() => setTemplates(false)} title={t('Templates')}>
        <ul className="grid gap-3">
          {PROGRAMS.map((p) => (
            <li key={p.name} className="rounded-2xl bg-raised p-4">
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="text-muted">{t(p.summary)}</p>
              <p className="mt-1 mb-3 text-sm">{p.days.map((d) => d.name).join(' · ')}</p>
              <Button
                look="primary"
                aria-label={t('Add {name}', { name: p.name })}
                onClick={async () => {
                  const added = routinesFromProgram(p);
                  if (await save(db.routines.bulkAdd(added))) {
                    setTemplates(false);
                    toast(t('Added {routines}', { routines: count(added.length, 'routine') }), () => db.routines.bulkDelete(added.map((r) => r.id)));
                  }
                }}
              >
                {t('Add {routines}', { routines: count(p.days.length, 'routine') })}
              </Button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

function RoutineCard({ routine: r }: { routine: Routine }) {
  const { findExercise } = useAppData();
  const start = useStartWorkout();
  const router = useRouter();
  const days = WEEK_ORDER.filter((d) => r.days.includes(d)).map((d) => weekdayName(d));
  return (
    <Card aria-label={r.name}>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="headline text-2xl break-words">{r.name}</h3>
          <p className="text-sm text-muted">
            {count(r.exercises.length, 'exercise')}
            {r.exercises.length > 0 && ` · ${t('about {n} min', { n: estimateMinutes(r) })}`}
          </p>
          {days.length > 0 && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted"><CalendarDays className="size-4" aria-hidden />{days.join(t(', '))}</p>}
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger aria-label={t('Options for {name}', { name: r.name })} className="-mt-1 -me-2 grid size-11 place-items-center rounded-full hover:bg-raised"><MoreVertical aria-hidden /></DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" className="z-50 min-w-48 rounded-2xl border border-line bg-panel p-1.5 text-text shadow-xl">
              <MenuItem icon={<Pencil />} onSelect={() => router.push(`/routines/edit?id=${r.id}`)}>{t('Edit')}</MenuItem>
              <MenuItem icon={<Copy />} onSelect={() => save(duplicateRoutine(r))}>{t('Duplicate')}</MenuItem>
              <MenuItem icon={<Trash2 />} danger onSelect={async () => {
                await save(db.routines.delete(r.id));
                toast(t('Deleted {name}', { name: r.name }), () => db.routines.put(r));
              }}>{t('Delete')}</MenuItem>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      <p className="mt-2 line-clamp-2 text-muted">{r.exercises.map((e) => findExercise(e.exerciseId)?.name).filter(Boolean).join(', ')}</p>
      {r.exercises.length ? (
        <Button look="primary" className="mt-3 w-full" aria-label={t('Start {name}', { name: r.name })} onClick={() => start(sessionFromRoutine(r, findExercise))}>{t('Start')}</Button>
      ) : (
        <LinkButton className="mt-3 w-full" href={`/routines/edit?id=${r.id}`}>{t('Add exercises')}</LinkButton>
      )}
    </Card>
  );
}

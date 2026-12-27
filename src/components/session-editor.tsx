'use client';

import { ArrowDown, ArrowUp, Check, Info, MoreVertical, Plus, Replace, Timer, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { unlockAudio } from '@/lib/alerts';
import { matchPreviousSets, previousExercise, suggestedValues } from '@/lib/calc';
import { blankSet, moveItem, toSessionExercise, type Mutate } from '@/lib/db';
import { useAppData } from '@/lib/hooks';
import { loadHeading, SET_TYPE_LABEL, setMarks, shortSet } from '@/lib/labels';
import { save, toast } from '@/lib/notify';
import { SET_TYPES } from '@/lib/types';
import type { Session, SessionExercise, WorkoutSet } from '@/lib/types';
import { loadInputText, parseDecimal, parseReps, toKg } from '@/lib/units';
import { ExercisePicker } from './exercise-list';
import { Button, Card, Choice, cx, Empty, LiveInput, LiveText, Sheet } from './ui';

export const REST_OPTIONS = [30, 60, 90, 120, 180];

/** Edits the exercises of a workout, both while training (`live`) and afterwards in history. */
export function SessionEditor({ session, mutate, live }: { session: Session; mutate: Mutate; live: boolean }) {
  const { sessions } = useAppData();
  const [adding, setAdding] = useState(false);
  const [replacing, setReplacing] = useState<SessionExercise | null>(null);

  return (
    <div className="grid gap-4">
      {session.exercises.length === 0 && (
        <Empty title="No exercises yet">Add the first one to start logging.</Empty>
      )}
      {session.exercises.map((e, i) => (
        <ExerciseCard
          key={e.id}
          exercise={e}
          previous={previousExercise(sessions, e.exerciseId, session.startedAt, session.id)}
          mutate={mutate}
          live={live}
          isFirst={i === 0}
          isLast={i === session.exercises.length - 1}
          onReplace={() => setReplacing(e)}
        />
      ))}
      <Button onClick={() => setAdding(true)}><Plus aria-hidden />Add exercise</Button>
      <Card>
        <label className="mb-1.5 block font-semibold" htmlFor="session-notes">Workout notes</label>
        <LiveText multiline aria-label="Workout notes" placeholder="How did it feel?" value={session.notes} onSave={(notes) => save(mutate((s) => { s.notes = notes; }))} />
      </Card>

      <ExercisePicker
        open={adding}
        onClose={() => setAdding(false)}
        title="Add exercises"
        onPick={(list) => save(mutate((s) => { s.exercises.push(...list.map((e) => toSessionExercise(e))); }))}
      />
      <ExercisePicker
        open={!!replacing}
        onClose={() => setReplacing(null)}
        title="Replace exercise"
        single
        onPick={async ([picked]) => {
          const old = replacing;
          if (!picked || !old) return;
          await save(mutate((s) => {
            const at = s.exercises.findIndex((e) => e.id === old.id);
            if (at < 0) return;
            const next = toSessionExercise(picked);
            // The plan carries over, the numbers do not: they belong to the other exercise.
            s.exercises[at] = {
              ...next, id: old.id, restSec: old.restSec, target: old.target,
              sets: old.sets.map((x) => blankSet({ type: x.type })),
            };
          }));
          toast(`Replaced ${old.name}`, () => mutate((s) => {
            const at = s.exercises.findIndex((e) => e.id === old.id);
            if (at >= 0) s.exercises[at] = old;
          }));
        }}
      />
    </div>
  );
}

function ExerciseCard({ exercise: e, previous, mutate, live, isFirst, isLast, onReplace }: {
  exercise: SessionExercise; previous: SessionExercise | null; mutate: Mutate; live: boolean;
  isFirst: boolean; isLast: boolean; onReplace: () => void;
}) {
  const { settings } = useAppData();
  const { unit } = settings;
  const [openSet, setOpenSet] = useState<string | null>(null);
  const [restOpen, setRestOpen] = useState(false);

  const prev = matchPreviousSets(e.sets, previous);
  const suggested = suggestedValues(e.sets, prev);
  const marks = setMarks(e.sets);
  const rest = e.restSec ?? settings.restSec;

  const change = (fn: (exercise: SessionExercise, session: Session) => void) =>
    save(mutate((s) => {
      const found = s.exercises.find((x) => x.id === e.id);
      if (found) fn(found, s);
    }));
  const changeSet = (id: string, fn: (set: WorkoutSet, exercise: SessionExercise, session: Session) => void) =>
    change((x, s) => {
      const found = x.sets.find((y) => y.id === id);
      if (found) fn(found, x, s);
    });

  async function toggle(id: string) {
    unlockAudio();
    let problem = '';
    // Everything is worked out from the saved workout, so a tap right after typing uses the new number.
    await changeSet(id, (set, x, s) => {
      if (set.done) {
        set.done = false;
        return;
      }
      const i = x.sets.indexOf(set);
      const blank = suggestedValues(x.sets, matchPreviousSets(x.sets, previous))[i]!;
      const loadKg = set.loadKg ?? blank.loadKg;
      const reps = set.reps ?? blank.reps;
      if (loadKg === null && x.kind !== 'bodyweight') problem = 'Enter a weight first';
      else if (reps === null) problem = 'Enter the reps first';
      if (problem) return;
      Object.assign(set, { loadKg, reps, done: true });
      if (live && settings.autoRest) {
        s.rest = { deadline: Date.now() + rest * 1000, totalSec: rest, pausedLeftMs: null };
      }
    });
    if (problem) toast(problem);
  }

  function removeSet(set: WorkoutSet) {
    const index = e.sets.indexOf(set);
    setOpenSet(null);
    void change((x) => { x.sets = x.sets.filter((y) => y.id !== set.id); });
    toast('Set removed', () => change((x) => { x.sets.splice(index, 0, set); }));
  }

  const selected = e.sets.find((s) => s.id === openSet);

  return (
    <Card aria-label={e.name}>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="headline text-[1.6rem]">{e.name}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {e.target ? `${e.target.repMin}–${e.target.repMax} reps · ` : ''}Rest {rest} s
            {e.perHand && ' · Weight per hand'}
          </p>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger aria-label={`Options for ${e.name}`} className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised">
            <MoreVertical aria-hidden />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" className="z-50 min-w-52 rounded-2xl border border-line bg-card p-1.5 text-text shadow-xl">
              <MenuItem icon={<Replace />} onSelect={onReplace}>Replace</MenuItem>
              <MenuItem icon={<Timer />} onSelect={() => setRestOpen(true)}>Rest time</MenuItem>
              <MenuItem icon={<ArrowUp />} disabled={isFirst} onSelect={() => change((_, s) => moveItem(s.exercises, e.id, -1))}>Move up</MenuItem>
              <MenuItem icon={<ArrowDown />} disabled={isLast} onSelect={() => change((_, s) => moveItem(s.exercises, e.id, 1))}>Move down</MenuItem>
              <DropdownMenu.Item asChild>
                <Link href={`/exercises/detail?id=${e.exerciseId}`} className={menuItemClass}><Info aria-hidden />How to do it</Link>
              </DropdownMenu.Item>
              <MenuItem
                icon={<Trash2 />}
                danger
                onSelect={() => {
                  let index = 0;
                  void change((_, s) => {
                    index = s.exercises.findIndex((x) => x.id === e.id);
                    s.exercises.splice(index, 1);
                  });
                  toast(`Removed ${e.name}`, () => mutate((s) => { s.exercises.splice(index, 0, e); }));
                }}
              >
                Remove
              </MenuItem>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <table className="mt-3 w-full table-fixed border-separate border-spacing-x-1 border-spacing-y-1 text-center">
        <thead className="text-xs text-muted">
          <tr>
            <th className="w-10 font-semibold">Set</th>
            <th className="font-semibold">Last time</th>
            <th className="w-[25%] font-semibold">{loadHeading(e, unit)}</th>
            <th className="w-[18%] font-semibold">Reps</th>
            <th className="w-12"><span className="sr-only">Done</span></th>
          </tr>
        </thead>
        <tbody>
          {e.sets.map((s, i) => (
            <tr key={s.id} data-testid="set-row">
              <td>
                <button
                  type="button"
                  aria-label={`Set ${i + 1} options, ${SET_TYPE_LABEL[s.type]}`}
                  onClick={() => setOpenSet(s.id)}
                  className="headline min-h-12 w-full rounded-xl bg-raised text-lg"
                >
                  {marks[i]}
                  {s.rpe !== null && <span className="block font-sans text-[0.7rem] leading-none font-semibold text-muted">@{s.rpe}</span>}
                </button>
              </td>
              <td className="text-sm leading-tight text-muted tabular-nums" data-testid="previous">
                {prev[i] ? shortSet(prev[i], e.kind, unit) : '–'}
              </td>
              <td>
                <LiveInput
                  aria-label={`Set ${i + 1} weight in ${unit}`}
                  inputMode="decimal"
                  value={s.loadKg}
                  format={(kg) => loadInputText(kg, unit)}
                  parse={(text) => {
                    const value = parseDecimal(text);
                    return value === null ? null : toKg(value, unit);
                  }}
                  allowEmpty={!s.done || e.kind === 'bodyweight'}
                  placeholder={suggested[i]!.loadKg === null ? '–' : loadInputText(suggested[i]!.loadKg, unit)}
                  onSave={(loadKg) => changeSet(s.id, (x) => { x.loadKg = loadKg; })}
                  className="headline border-transparent px-0! text-center text-xl tabular-nums"
                />
              </td>
              <td>
                <LiveInput
                  aria-label={`Set ${i + 1} reps`}
                  inputMode="numeric"
                  value={s.reps}
                  format={String}
                  parse={parseReps}
                  allowEmpty={!s.done}
                  placeholder={suggested[i]!.reps?.toString() ?? '–'}
                  onSave={(reps) => changeSet(s.id, (x) => { x.reps = reps; })}
                  className="headline border-transparent px-0! text-center text-xl tabular-nums"
                />
              </td>
              <td>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={s.done}
                  aria-label={`Set ${i + 1} done`}
                  onClick={() => toggle(s.id)}
                  className={cx('grid h-12 w-full place-items-center rounded-xl border-2', s.done ? 'border-transparent bg-brand text-ink' : 'border-field text-muted')}
                >
                  <Check aria-hidden strokeWidth={s.done ? 3.5 : 2} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Button look="ghost" className="w-full" onClick={() => change((x) => { x.sets.push(blankSet()); })}>
        <Plus className="size-5" aria-hidden />Add set
      </Button>
      <LiveText
        aria-label={`Notes for ${e.name}`}
        placeholder="Add a note"
        value={e.notes}
        onSave={(notes) => change((x) => { x.notes = notes; })}
        className="border-transparent! bg-transparent!"
      />

      <Sheet open={!!selected} onClose={() => setOpenSet(null)} title={selected ? `Set ${e.sets.indexOf(selected) + 1}` : ''}>
        {selected && (
          <div className="grid gap-5">
            <Choice
              label="Type"
              value={selected.type}
              options={SET_TYPES.map((value) => ({ value, label: SET_TYPE_LABEL[value] }))}
              onChange={(type) => changeSet(selected.id, (x) => { x.type = type; })}
            />
            <Choice
              label="Effort (RPE, 10 = nothing left)"
              value={selected.rpe ?? 0}
              options={[{ value: 0, label: 'None' }, ...[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => ({ value: v, label: String(v) }))]}
              onChange={(v) => changeSet(selected.id, (x) => { x.rpe = v || null; })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={e.sets[0] === selected} onClick={() => change((x) => moveItem(x.sets, selected.id, -1))}><ArrowUp aria-hidden />Move up</Button>
              <Button disabled={e.sets.at(-1) === selected} onClick={() => change((x) => moveItem(x.sets, selected.id, 1))}><ArrowDown aria-hidden />Move down</Button>
            </div>
            <Button look="danger" onClick={() => removeSet(selected)}><Trash2 aria-hidden />Remove set</Button>
          </div>
        )}
      </Sheet>
      <Sheet open={restOpen} onClose={() => setRestOpen(false)} title="Rest time">
        <Choice
          label={`After each set of ${e.name}`}
          value={rest}
          options={REST_OPTIONS.map((value) => ({ value, label: `${value} s` }))}
          onChange={(restSec) => { void change((x) => { x.restSec = restSec; }); setRestOpen(false); }}
        />
      </Sheet>
    </Card>
  );
}

const menuItemClass =
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-raised [&_svg]:size-5';

export const MenuItem = ({ icon, danger, children, ...props }: {
  icon: ReactNode; danger?: boolean; children: ReactNode; disabled?: boolean; onSelect: () => unknown;
}) => (
  <DropdownMenu.Item {...props} className={cx(menuItemClass, danger && 'text-danger')}>{icon}{children}</DropdownMenu.Item>
);


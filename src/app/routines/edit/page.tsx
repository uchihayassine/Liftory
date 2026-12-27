'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ExercisePicker } from '@/components/exercise-list';
import { REST_OPTIONS } from '@/components/session-editor';
import { useStartWorkout } from '@/components/start-workout';
import { Button, Card, cx, Empty, IconButton, inputClass, LinkButton, LiveInput, LiveText, PageHeader, parseWhole } from '@/components/ui';
import { WEEK_ORDER, WEEKDAYS } from '@/lib/dates';
import { editRoutine, moveItem, newId, sessionFromRoutine } from '@/lib/db';
import { useAppData, useParam } from '@/lib/hooks';
import { save, toast } from '@/lib/notify';
import type { Routine, RoutineExercise } from '@/lib/types';

export default function EditRoutinePage() {
  const id = useParam('id');
  const { routines } = useAppData();
  const routine = routines.find((r) => r.id === id);
  if (!routine) {
    return <Empty title="Routine not found"><LinkButton className="mt-3" href="/workout">Back to routines</LinkButton></Empty>;
  }
  return <Editor key={routine.id} routine={routine} />;
}

function Editor({ routine: r }: { routine: Routine }) {
  const { settings, findExercise } = useAppData();
  const start = useStartWorkout();
  const [adding, setAdding] = useState(false);
  const change = (fn: (routine: Routine) => void) => save(editRoutine(r.id)(fn));

  return (
    <>
      <PageHeader title="Edit routine" back="/workout">
        <LinkButton href="/workout" look="ghost" className="px-2">Done</LinkButton>
      </PageHeader>
      <Card className="grid gap-4">
        <LiveText aria-label="Routine name" value={r.name} maxLength={80} onSave={(name) => change((x) => { x.name = name.trim() || 'Routine'; })} className="text-lg font-bold" />
        <fieldset>
          <legend className="mb-1.5 font-semibold">Training days (optional)</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEK_ORDER.map((d) => {
              const on = r.days.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => change((x) => { x.days = on ? x.days.filter((y) => y !== d) : [...x.days, d]; })}
                  className={cx('min-h-11 rounded-full text-sm', on ? 'bg-primary font-semibold text-on-primary' : 'bg-raised')}>
                  {WEEKDAYS[d]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <LiveText multiline aria-label="Routine notes" placeholder="Notes" value={r.notes} onSave={(notes) => change((x) => { x.notes = notes; })} />
      </Card>

      <div className="mt-4 grid gap-3">
        {!r.exercises.length && <Empty title="No exercises yet">Add the exercises you want to do, in order.</Empty>}
        {r.exercises.map((e, i) => {
          const name = findExercise(e.exerciseId)?.name ?? 'Unknown exercise';
          const edit = (fn: (exercise: RoutineExercise) => void) =>
            change((x) => { const found = x.exercises.find((y) => y.id === e.id); if (found) fn(found); });
          const number = (label: string, key: 'sets' | 'repMin' | 'repMax', max: number) => (
            <label className="text-sm">
              <span className="mb-1 block text-muted">{label}</span>
              <LiveInput
                aria-label={`${label} for ${name}`}
                inputMode="numeric"
                value={e[key]}
                format={String}
                parse={parseWhole(1, max)}
                onSave={(v) => edit((x) => {
                  if (v === null) return;
                  x[key] = v;
                })}
                onBlurCapture={() => edit((x) => { if (x.repMin > x.repMax) [x.repMin, x.repMax] = [x.repMax, x.repMin]; })}
                className="text-center"
              />
            </label>
          );
          return (
            <Card key={e.id} aria-label={name}>
              <div className="flex items-center">
                <h2 className="min-w-0 flex-1 font-bold">{name}</h2>
                <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => change((x) => moveItem(x.exercises, e.id, -1))}><ArrowUp aria-hidden /></IconButton>
                <IconButton label={`Move ${name} down`} disabled={i === r.exercises.length - 1} onClick={() => change((x) => moveItem(x.exercises, e.id, 1))}><ArrowDown aria-hidden /></IconButton>
                <IconButton label={`Remove ${name}`} onClick={() => {
                  void change((x) => { x.exercises = x.exercises.filter((y) => y.id !== e.id); });
                  toast(`Removed ${name}`, () => editRoutine(r.id)((x) => { x.exercises.splice(i, 0, e); }));
                }}><Trash2 aria-hidden /></IconButton>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {number('Sets', 'sets', 20)}
                {number('Min reps', 'repMin', 200)}
                {number('Max reps', 'repMax', 200)}
                <label className="text-sm">
                  <span className="mb-1 block text-muted">Rest</span>
                  <select aria-label={`Rest for ${name}`} value={e.restSec} onChange={(ev) => edit((x) => { x.restSec = Number(ev.target.value); })} className={cx(inputClass, 'px-1.5')}>
                    {[...new Set([...REST_OPTIONS, e.restSec])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{s} s</option>)}
                  </select>
                </label>
              </div>
              <LiveText aria-label={`Notes for ${name}`} placeholder="Add a note" value={e.notes} onSave={(notes) => edit((x) => { x.notes = notes; })} className="mt-2" />
            </Card>
          );
        })}
        <Button onClick={() => setAdding(true)}><Plus aria-hidden />Add exercise</Button>
        {r.exercises.length > 0 && <Button look="primary" onClick={() => start(sessionFromRoutine(r, findExercise))}>Start this routine</Button>}
      </div>
      <p className="mt-4 text-sm text-muted">Changes save as you type. Workouts you already finished stay as they were.</p>

      <ExercisePicker
        open={adding}
        onClose={() => setAdding(false)}
        title="Add exercises"
        onPick={(list) => change((x) => {
          x.exercises.push(...list.map((e) => ({ id: newId(), exerciseId: e.id, sets: 3, repMin: 8, repMax: 12, restSec: settings.restSec, notes: '' })));
        })}
      />
    </>
  );
}

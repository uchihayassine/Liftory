import { formatLoad } from './units';
import type { Kind, SetType, Unit, WorkoutSet } from './types';

export const SET_TYPE_LABEL: Record<SetType, string> = {
  working: 'Working', warmup: 'Warm-up', drop: 'Drop set', failure: 'To failure',
};

export function loadHeading(e: { kind: Kind; perHand: boolean }, unit: Unit) {
  if (e.kind === 'bodyweight') return `+${unit}`;
  if (e.kind === 'assisted') return `Assist ${unit}`;
  return e.perHand ? `${unit} / hand` : unit;
}

/** "62.5 kg × 8", "Bodyweight × 8", "+10 kg × 8" or "20 kg assist × 8". */
export function describeSet(s: Pick<WorkoutSet, 'loadKg' | 'reps'>, kind: Kind, unit: Unit) {
  const load = s.loadKg === null ? null : `${formatLoad(s.loadKg, unit)} ${unit}`;
  const reps = `× ${s.reps ?? '?'}`;
  if (kind === 'bodyweight') return s.loadKg ? `+${load} ${reps}` : `Bodyweight ${reps}`;
  return `${load ?? '?'}${kind === 'assisted' ? ' assist' : ''} ${reps}`;
}

/** Short form for the narrow column beside the inputs. */
export function shortSet(s: Pick<WorkoutSet, 'loadKg' | 'reps'>, kind: Kind, unit: Unit) {
  const load = s.loadKg === null ? 'BW' : formatLoad(s.loadKg, unit);
  return `${kind === 'bodyweight' && s.loadKg ? '+' : ''}${load} × ${s.reps ?? '?'}`;
}

/** 1 to 3, W, D or F: the marker at the start of a set row. */
export function setMarks(sets: WorkoutSet[]) {
  let n = 0;
  return sets.map((s) => {
    if (s.type === 'warmup') return 'W';
    n++;
    return s.type === 'drop' ? 'D' : s.type === 'failure' ? 'F' : String(n);
  });
}

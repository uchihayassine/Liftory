import { formatLoad } from './units';
import { isolate, t, type Text } from '@/i18n';
import type { Kind, SetType, Unit, WorkoutSet } from './types';

export const SET_TYPE_LABEL: Record<SetType, Text> = {
  working: 'Working', warmup: 'Warm-up', drop: 'Drop set', failure: 'To failure',
};

export function loadHeading(e: { kind: Kind; perHand: boolean }, unit: Unit) {
  if (e.kind === 'bodyweight') return isolate(`+${unit}`);
  if (e.kind === 'assisted') return t('Assist {unit}', { unit });
  return e.perHand ? t('{unit} / hand', { unit }) : unit;
}

/** "62.5 kg × 8", "Bodyweight × 8", "+10 kg × 8" or "20 kg assist × 8". */
export function describeSet(s: Pick<WorkoutSet, 'loadKg' | 'reps'>, kind: Kind, unit: Unit) {
  const reps = s.reps ?? '?';
  const load = s.loadKg === null ? '?' : `${formatLoad(s.loadKg, unit)} ${unit}`;
  if (kind === 'bodyweight') return s.loadKg ? isolate(`+${load} × ${reps}`) : `${t('Bodyweight')} × ${reps}`;
  if (kind === 'assisted') return t('{load} assist × {reps}', { load, reps });
  return isolate(`${load} × ${reps}`);
}

/** Short form for the narrow column beside the inputs. */
export function shortSet(s: Pick<WorkoutSet, 'loadKg' | 'reps'>, kind: Kind, unit: Unit) {
  const load = s.loadKg === null ? t('BW') : formatLoad(s.loadKg, unit);
  return isolate(`${kind === 'bodyweight' && s.loadKg ? '+' : ''}${load} × ${s.reps ?? '?'}`);
}

/** 1 to 3, W, D or F: the marker at the start of a set row. */
export function setMarks(sets: WorkoutSet[]) {
  let n = 0;
  return sets.map((s) => {
    if (s.type === 'warmup') return t('W');
    n++;
    return s.type === 'drop' ? t('D') : s.type === 'failure' ? t('F') : String(n);
  });
}

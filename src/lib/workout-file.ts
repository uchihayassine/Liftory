import { FIT_BY_MUSCLE, FIT_EXERCISES } from '@/data/fit-exercises';
import { activeMs } from './calc';
import { dayKey } from './dates';
import type { Session, SessionExercise, Unit } from './types';
import { formatLoad } from './units';

const doneSets = (e: SessionExercise) => e.sets.filter((s) => s.done);

/** A finished workout as a FIT file, which Strava and Garmin can read. Notes are private and stay out. */
export async function workoutFile(s: Session, unit: Unit) {
  // Large and rarely needed, so it is loaded on demand. It is stored for offline use like everything else.
  const { Encoder, Profile } = await import('@garmin/fitsdk');
  const types = Profile.types as unknown as Record<string, Record<number, string>>;
  const numberOf = (type: string, name: string) => {
    const found = Object.entries(types[type] ?? {}).find(([, value]) => value === name);
    if (!found) throw new Error(`FIT has no ${name} in ${type}`);
    return Number(found[0]);
  };

  const encoder = new Encoder();
  const write = (type: keyof typeof Profile.MesgNum, fields: object) => encoder.onMesg(Profile.MesgNum[type]!, fields as never);

  const start = new Date(s.startedAt);
  const elapsed = Math.max(1, Math.round(((s.finishedAt ?? s.startedAt) - s.startedAt) / 1000));
  const active = Math.max(1, Math.round(activeMs(s, s.startedAt) / 1000));
  const end = new Date(s.startedAt + elapsed * 1000);

  write('FILE_ID', { type: 'activity', manufacturer: 'development', product: 1, timeCreated: start });
  write('EVENT', { timestamp: start, event: 'timer', eventType: 'start' });

  const sets = s.exercises.flatMap((e) => doneSets(e).map((x) => ({ e, x })));
  sets.forEach(({ e, x }, i) => {
    const [category = '', name] = (FIT_EXERCISES[e.exerciseId] ?? FIT_BY_MUSCLE[e.primary]).split('/');
    // Liftory does not keep the time of each set, so they are spread evenly to stay in order.
    const at = new Date(s.startedAt + Math.floor((elapsed * i) / sets.length) * 1000);
    write('SET', {
      messageIndex: i,
      timestamp: at,
      startTime: at,
      setType: 'active',
      category: [category],
      ...(name && { categorySubtype: [numberOf(`${category}ExerciseName`, name)] }),
      ...(x.reps && { repetitions: x.reps }),
      // Help from an assisted machine is not weight lifted.
      ...(x.loadKg && e.kind !== 'assisted' && { weight: x.loadKg, weightDisplayUnit: unit === 'kg' ? 'kilogram' : 'pound' }),
    });
  });

  write('EVENT', { timestamp: end, event: 'timer', eventType: 'stopAll' });
  const summary = {
    messageIndex: 0, timestamp: end, startTime: start, totalElapsedTime: elapsed, totalTimerTime: active,
    sport: 'training', subSport: 'strengthTraining',
  };
  write('LAP', { ...summary, event: 'lap', eventType: 'stop' });
  write('SESSION', { ...summary, event: 'session', eventType: 'stop', firstLapIndex: 0, numLaps: 1 });
  write('ACTIVITY', {
    timestamp: end,
    // The clock on the wall, in seconds since the start of 1990.
    localTimestamp: Math.round((end.getTime() - end.getTimezoneOffset() * 60_000 - Date.UTC(1989, 11, 31)) / 1000),
    totalTimerTime: active, numSessions: 1, type: 'manual', event: 'activity', eventType: 'stop',
  });
  return new File([encoder.close().slice()], `liftory-workout-${dayKey(s.startedAt)}.fit`, { type: 'application/octet-stream' });
}

/** The sets as Strava's app reads pasted text: "3x10 Barbell Bench Press 60 kg". Always in English. */
export const workoutText = (s: Session, unit: Unit) =>
  s.exercises.flatMap((e) => {
    const rows: { n: number; reps: number; load: string }[] = [];
    for (const x of doneSets(e)) {
      if (!x.reps) continue;
      const load = x.loadKg && e.kind !== 'assisted' ? ` ${formatLoad(x.loadKg, unit)} ${unit}` : '';
      const last = rows.at(-1);
      if (last && last.reps === x.reps && last.load === load) last.n++;
      else rows.push({ n: 1, reps: x.reps, load });
    }
    return rows.map((r) => `${r.n}x${r.reps} ${e.name}${r.load}`);
  }).join('\n');

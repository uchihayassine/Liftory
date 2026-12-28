import { db } from './db';
import type { Activity } from './types';

export type FileProblem = 'unreadable' | 'other-sport';
export class ActivityFileError extends Error {
  constructor(readonly problem: FileProblem) {
    super(problem);
  }
}

type Sport = Activity['sport'];
interface Point { time: number; lat: number; lon: number; height: number | null }

/** Reads a run or ride from a GPX, TCX or FIT file, also when it is packed as .gz. */
export async function readActivity(file: File): Promise<Activity> {
  let bytes = new Uint8Array(await file.arrayBuffer());
  try {
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const unpacked = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = new Uint8Array(await new Response(unpacked).arrayBuffer());
    }
    const isFit = String.fromCharCode(...bytes.subarray(8, 12)) === '.FIT';
    const found = isFit ? await readFit(bytes) : readXml(new TextDecoder().decode(bytes));
    if (!Number.isFinite(found.startedAt) || !(found.movingSec > 0)) throw new ActivityFileError('unreadable');
    return {
      ...found,
      id: `activity-${Math.round(found.startedAt / 1000)}`,
      name: (found.name || nameFromFile(file.name)).slice(0, 200),
      updatedAt: Date.now(),
    };
  } catch (error) {
    if (error instanceof ActivityFileError) throw error;
    console.error(error);
    throw new ActivityFileError('unreadable');
  }
}

type Found = Omit<Activity, 'id' | 'updatedAt'>;

/** Strava names files after the activity: Morning_Run.gpx. A name of digits says nothing. */
function nameFromFile(name: string) {
  const text = name.replace(/(\.(gpx|tcx|fit|gz))+$/i, '').replace(/_+/g, ' ').trim();
  return /\p{L}{2}/u.test(text) ? text : '';
}

async function readFit(bytes: Uint8Array): Promise<Found> {
  const { Decoder, Stream } = await import('@garmin/fitsdk');
  const { messages } = new Decoder(Stream.fromArrayBuffer(bytes.slice().buffer)).read();
  const s = messages.sessionMesgs?.[0];
  if (!s) throw new ActivityFileError('unreadable');
  return {
    name: '',
    sport: sportOf(String(s.sport ?? '')) ?? other(),
    startedAt: new Date(s.startTime as Date | string).getTime(),
    movingSec: Math.round(Number(s.totalMovingTime ?? s.totalTimerTime ?? s.totalElapsedTime ?? 0)),
    meters: Number(s.totalDistance ?? 0),
    climbMeters: Number(s.totalAscent ?? 0),
  };
}

const other = (): never => {
  throw new ActivityFileError('other-sport');
};

/** Numbers are Strava's old GPX types. Undefined for a sport Liftory does not show. */
function sportOf(text: string): Sport | undefined {
  if (/run|^9$/i.test(text)) return 'run';
  if (/cycl|bik|rid|^1$/i.test(text)) return 'ride';
  return undefined;
}

function readXml(text: string): Found {
  // Some exports have spaces before the first tag, which XML does not allow.
  const xml = new DOMParser().parseFromString(text.trim(), 'text/xml');
  const all = (from: Document | Element, tag: string) => [...from.getElementsByTagNameNS('*', tag)];
  const textOf = (from: Document | Element, tag: string) => all(from, tag)[0]?.textContent?.trim() ?? '';
  const numberIn = (from: Element, tag: string) => {
    const value = textOf(from, tag);
    return value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  };

  const track = all(xml, 'trk')[0];
  const activity = all(xml, 'Activity')[0];
  if (track) {
    const points = all(track, 'trkpt').map((p) => ({
      time: Date.parse(textOf(p, 'time')), lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')), height: numberIn(p, 'ele'),
    }));
    const measured = measure(points);
    const child = (tag: string) => [...track.children].find((c) => c.localName === tag)?.textContent?.trim() ?? '';
    const type = child('type');
    // Without a type, only speed is left to tell: few people run faster than 16 km/h on average.
    const sport = type ? sportOf(type) ?? other() : measured.meters / measured.movingSec > 4.5 ? 'ride' : 'run';
    return { ...measured, sport, name: child('name') };
  }
  if (activity) {
    const laps = all(activity, 'Lap');
    const points = all(activity, 'Trackpoint').flatMap((p) => {
      const [lat, lon] = [numberIn(p, 'LatitudeDegrees'), numberIn(p, 'LongitudeDegrees')];
      return lat === null || lon === null ? [] : [{ time: Date.parse(textOf(p, 'Time')), lat, lon, height: numberIn(p, 'AltitudeMeters') }];
    });
    const sum = (tag: string) =>
      laps.reduce((n, lap) => n + Number([...lap.children].find((c) => c.localName === tag)?.textContent ?? 0), 0);
    return {
      name: '',
      sport: sportOf(activity.getAttribute('Sport') ?? '') ?? other(),
      startedAt: Date.parse(laps[0]?.getAttribute('StartTime') ?? textOf(activity, 'Id')),
      movingSec: Math.round(sum('TotalTimeSeconds')),
      meters: sum('DistanceMeters'),
      climbMeters: measure(points).climbMeters,
    };
  }
  throw new ActivityFileError('unreadable');
}

const EARTH_METERS = 6_371_000;
function metersBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * EARTH_METERS * Math.asin(Math.sqrt(h));
}

/** Totals from GPS points. Standing still does not count as moving, nor do height changes under 3 m as climbing. */
export function measure(points: Point[]) {
  let [meters, moving, climbMeters] = [0, 0, 0];
  let low = points[0]?.height ?? null;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const step = metersBetween(a, b);
    const seconds = (b.time - a.time) / 1000;
    meters += step;
    if (seconds > 0 && step / seconds > 0.5) moving += seconds;
    if (b.height === null) continue;
    if (low === null || b.height < low) low = b.height;
    else if (b.height - low >= 3) {
      climbMeters += b.height - low;
      low = b.height;
    }
  }
  return { startedAt: points[0]?.time ?? NaN, movingSec: Math.round(moving), meters, climbMeters };
}

/** Saves an activity. The same one from another file, starting within a minute, is replaced. */
export const saveActivity = (a: Activity) =>
  db.transaction('rw', db.activities, async () => {
    const same = await db.activities.where('startedAt').between(a.startedAt - 60_000, a.startedAt + 60_000).first();
    await db.activities.put({ ...a, id: same?.id ?? a.id });
    return !same;
  });

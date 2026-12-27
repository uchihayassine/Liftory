export const DAY_MS = 86_400_000;
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Weekday numbers in display order, Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function dayKey(time: number | Date) {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Noon local time, so daylight saving changes never move the day. */
export const dayKeyToTime = (key: string) => new Date(`${key}T12:00:00`).getTime();

export function addDays(time: number, days: number) {
  const d = new Date(time);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Monday 00:00 local time of the week containing the given time. */
export function startOfWeek(time: number) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function formatDate(time: number, withYear = new Date(time).getFullYear() !== new Date().getFullYear()) {
  return new Date(time).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }),
  });
}

export const formatShortDate = (time: number) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** 1:04:09 or 4:09 */
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function formatDuration(ms: number) {
  const min = Math.round(ms / 60_000);
  if (min < 1) return 'Under 1 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

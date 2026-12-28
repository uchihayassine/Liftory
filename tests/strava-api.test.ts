// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET, POST } from '../api/strava/[action]';

const HOST = 'liftory.example';
const now = () => Math.floor(Date.now() / 1000);
const tokens = (n: number, expiresIn = 21_600) => ({ access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_at: now() + expiresIn });

/** Answers of a pretend Strava, by "METHOD /path". A function sees the request. */
type Answer = unknown | ((init: RequestInit) => unknown);
let answers: Record<string, Answer[]>;
let calls: { key: string; init: RequestInit }[];

beforeEach(() => {
  vi.stubEnv('STRAVA_CLIENT_ID', '123');
  vi.stubEnv('STRAVA_CLIENT_SECRET', 'secret');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  answers = {};
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${new URL(url).pathname}`;
    calls.push({ key, init });
    const answer = answers[key]?.shift();
    if (answer === undefined) throw new Error(`Unexpected ${key}`);
    return answer instanceof Response ? answer : Response.json(answer);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const ask = (path: string, cookie = '', init: RequestInit = {}) =>
  new Request(`https://${HOST}/api/strava/${path}`, { ...init, headers: { host: HOST, cookie, ...init.headers } });
const post = (action: string, cookie: string, body: unknown = {}, origin = `https://${HOST}`) =>
  POST(ask(`${action}/`, cookie, { method: 'POST', body: JSON.stringify(body), headers: { origin } }));

const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]!);
const session = (r: Response) => cookies(r).find((c) => c.startsWith('__Host-strava='));

async function signIn(first = tokens(1), query = 'scope=read,activity:read,activity:write&code=abc') {
  const start = await GET(ask('connect/'));
  const url = new URL(start.headers.get('location')!);
  answers['POST /api/v3/oauth/token'] = [first];
  const done = await GET(ask(`callback/?state=${url.searchParams.get('state')}&${query}`, cookies(start)[0]));
  return { url, done, cookie: session(done) ?? '' };
}

const workout = { id: 'w1', name: 'Push Day', description: 'Bench', workout: { version: '1.0', sets: [] } };

it('signs in without showing the tokens to the page', async () => {
  const { url, done, cookie } = await signIn();
  expect(url.origin + url.pathname).toBe('https://www.strava.com/oauth/authorize');
  expect(url.searchParams.get('redirect_uri')).toBe(`https://${HOST}/api/strava/callback/`);
  expect(done.headers.get('location')).toBe('/profile/?strava=connected');
  expect(cookie).not.toContain('refresh-1');
  expect(done.headers.getSetCookie().every((c) => c.includes('HttpOnly') && c.includes('Secure'))).toBe(true);
});

it('refuses a sign-in it did not start, a cancelled one, and one with a permission missing', async () => {
  const forged = await GET(ask('callback/?state=x&code=abc&scope=activity:read,activity:write'));
  expect(forged.headers.get('location')).toBe('/profile/?strava=failed');
  for (const query of ['error=access_denied', 'scope=read,activity:write&code=abc']) {
    const { done, cookie } = await signIn(tokens(1), query);
    expect(done.headers.get('location')).toBe('/profile/?strava=denied');
    expect(cookie).toBe('');
  }
});

it('says so when the keys are missing', async () => {
  vi.stubEnv('STRAVA_CLIENT_SECRET', '');
  expect((await GET(ask('connect/'))).headers.get('location')).toBe('/profile/?strava=not-set-up');
});

it('lists runs and rides only', async () => {
  const { cookie } = await signIn();
  const activity = { id: 1, id_str: '1', name: 'Morning', start_date: '2026-12-01T07:00:00Z', moving_time: 1800, distance: 5000, total_elevation_gain: 20 };
  answers['GET /api/v3/athlete/activities'] = [[
    { ...activity, sport_type: 'TrailRun', device_name: 'Garmin Forerunner 255' },
    { ...activity, id: 2, id_str: undefined, sport_type: 'GravelRide' },
    { ...activity, id: 3, sport_type: 'WeightTraining' },
  ]];
  const list = await (await GET(ask('activities/', cookie))).json();
  expect(list).toMatchObject([
    { id: '1', sport: 'run', startedAt: Date.parse('2026-12-01T07:00:00Z'), movingSec: 1800, meters: 5000, device: 'Garmin Forerunner 255' },
    { id: '2', sport: 'ride', device: null },
  ]);
  expect(calls.at(-1)!.init.headers).toEqual({ Authorization: 'Bearer access-1' });
});

it('keeps the renewed sign-in even when the request after it fails', async () => {
  const { cookie } = await signIn(tokens(1, 60));
  answers['POST /api/v3/oauth/token'] = [tokens(2)];
  answers['GET /api/v3/athlete/activities'] = [new Response('', { status: 500 }), []];
  const failed = await GET(ask('activities/', cookie));
  expect(failed.status).toBe(502);
  expect(String(calls.at(-2)!.init.body)).toContain('refresh_token=refresh-1');
  // The new sign-in is still valid, so nothing is renewed again.
  expect((await GET(ask('activities/', session(failed)))).status).toBe(200);
  expect(calls.at(-1)!.init.headers).toEqual({ Authorization: 'Bearer access-2' });
});

it('signs out when Strava no longer accepts the sign-in, or the cookie was changed', async () => {
  const { cookie } = await signIn();
  answers['GET /api/v3/athlete/activities'] = [new Response('', { status: 401 })];
  const revoked = await GET(ask('activities/', cookie));
  expect(revoked.status).toBe(401);
  expect(session(revoked)).toBe('__Host-strava=');
  expect((await GET(ask('activities/', `${cookie.slice(0, -4)}AAAA`))).status).toBe(401);
  expect((await GET(ask('activities/'))).status).toBe(401);
});

it('uploads a workout and waits for the activity', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  const { cookie } = await signIn();
  answers['POST /api/v3/uploads'] = [{ id: 7, id_str: '7', error: null, activity_id: null }];
  answers['GET /api/v3/uploads/7'] = [{ id: 7, error: null, activity_id: null }, { id: 7, error: null, activity_id: 99 }];
  const sending = post('upload', cookie, workout);
  await vi.runAllTimersAsync();
  expect(await (await sending).json()).toEqual({ activityId: '99' });
  const form = calls.find((c) => c.key === 'POST /api/v3/uploads')!.init.body as FormData;
  expect(Object.fromEntries([...form].filter(([k]) => k !== 'file'))).toEqual({
    data_type: 'json', sport_type: 'WeightTraining', name: 'Push Day', description: 'Bench', external_id: 'liftory-w1',
  });
  expect(JSON.parse(await (form.get('file') as File).text())).toEqual(workout.workout);
});

it('treats a workout already on Strava as sent, and reports a refused one', async () => {
  const { cookie } = await signIn();
  answers['POST /api/v3/uploads'] = [
    { id: 7, error: "liftory-w1.json duplicate of <a href='/activities/21234316'>Push Day</a>", activity_id: null },
    { id: 8, error: 'There was an error processing your activity.', activity_id: null },
  ];
  expect(await (await post('upload', cookie, workout)).json()).toEqual({ activityId: '21234316' });
  expect((await post('upload', cookie, workout)).status).toBe(422);
});

it('accepts requests from its own pages only', async () => {
  const { cookie } = await signIn();
  expect((await post('upload', cookie, workout, 'https://elsewhere.example')).status).toBe(403);
});

it('ends the access at Strava when disconnecting', async () => {
  const { cookie } = await signIn();
  answers['POST /oauth/revoke'] = [new Response(null, { status: 200 })];
  const response = await post('disconnect', cookie);
  expect(session(response)).toBe('__Host-strava=');
  expect(String(calls.at(-1)!.init.body)).toContain('token=refresh-1');
});

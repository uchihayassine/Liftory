import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * The only server part of Liftory. Strava needs a secret key that must not be in the app, so sign-in and
 * requests to Strava pass through here. Nothing is stored: the sign-in is kept in an encrypted cookie on
 * the person's device, which the page itself cannot read.
 */

const STRAVA = 'https://www.strava.com';
const SCOPES = ['activity:read', 'activity:write'];
const SESSION = '__Host-strava';
const STATE = '__Host-strava-state';
const DAY = 86_400;

/** Sport types shown in Liftory. */
const SPORTS: Record<string, 'run' | 'ride'> = {
  Run: 'run', TrailRun: 'run', VirtualRun: 'run',
  Ride: 'ride', MountainBikeRide: 'ride', GravelRide: 'ride', EBikeRide: 'ride', EMountainBikeRide: 'ride', VirtualRide: 'ride',
};

interface Tokens { access: string; refresh: string; /** Seconds since 1970. */ expires: number }

/** An answer other than success, sent to the app as { error }. */
class Problem extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}
const signedOut = () => new Problem(401, 'signed-out');

function keys() {
  const { STRAVA_CLIENT_ID: id, STRAVA_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw new Problem(503, 'not-set-up');
  return { id, secret };
}

// ---- Cookies ----

const cookieKey = () => createHash('sha256').update(`liftory cookie ${keys().secret}`).digest();

function seal(tokens: Tokens) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', cookieKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(tokens)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function unseal(text: string): Tokens | null {
  try {
    const data = Buffer.from(text, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', cookieKey(), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString()) as Tokens;
  } catch (error) {
    if (error instanceof Problem) throw error;
    return null; // Changed, damaged, or made with an older secret.
  }
}

const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

const readCookie = (request: Request, name: string) =>
  (request.headers.get('cookie') ?? '').split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

const keepSignedIn = (tokens: Tokens) => cookie(SESSION, seal(tokens), 400 * DAY);

// ---- Strava ----

async function requestTokens(params: Record<string, string>) {
  const { id, secret } = keys();
  const response = await fetch(`${STRAVA}/api/v3/oauth/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }),
  });
  if (response.status === 400 || response.status === 401) throw signedOut();
  await check(response);
  const data = (await response.json()) as { access_token: string; refresh_token: string; expires_at: number };
  return { access: data.access_token, refresh: data.refresh_token, expires: data.expires_at };
}

async function check(response: Response) {
  if (response.ok) return;
  if (response.status === 401) throw signedOut();
  console.error(`Strava answered ${response.status}: ${(await response.text()).slice(0, 500)}`);
  throw new Problem(response.status === 429 ? 429 : 502, response.status === 429 ? 'busy' : 'strava');
}

async function strava<T>(tokens: Tokens, path: string, init: RequestInit = {}) {
  const response = await fetch(`${STRAVA}/api/v3${path}`, { ...init, headers: { Authorization: `Bearer ${tokens.access}` } });
  await check(response);
  return (await response.json()) as T;
}

/**
 * Runs a request for the signed-in person. Strava replaces the refresh token when it renews a sign-in, and the
 * old one stops working, so the new one goes back to the device even when the request itself fails.
 */
async function signedIn(request: Request, run: (tokens: Tokens) => Promise<Response>) {
  let tokens = unseal(readCookie(request, SESSION) ?? '');
  if (!tokens) throw signedOut();
  const renew = tokens.expires - Date.now() / 1000 < 300;
  if (renew) tokens = await requestTokens({ grant_type: 'refresh_token', refresh_token: tokens.refresh });
  const response = await run(tokens).catch(failed);
  if (renew && response.status !== 401) response.headers.append('Set-Cookie', keepSignedIn(tokens));
  return response;
}

// ---- Answers ----

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function failed(error: unknown) {
  if (!(error instanceof Problem)) console.error(error);
  const { status, code } = error instanceof Problem ? error : new Problem(502, 'strava');
  const response = json({ error: code }, status);
  if (status === 401) response.headers.append('Set-Cookie', cookie(SESSION, '', 0));
  return response;
}

function redirect(url: string, ...cookies: string[]) {
  const response = new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store' } });
  cookies.forEach((c) => response.headers.append('Set-Cookie', c));
  return response;
}

const backToProfile = (result: string, ...cookies: string[]) =>
  redirect(`/profile/?strava=${result}`, cookie(STATE, '', 0), ...cookies);

const actionOf = (request: Request) => new URL(request.url).pathname.split('/').filter(Boolean).at(-1);

// ---- Actions ----

function connect(request: Request) {
  const state = randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    client_id: keys().id,
    redirect_uri: `https://${request.headers.get('host')}/api/strava/callback/`,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: SCOPES.join(','),
    state,
  });
  return redirect(`${STRAVA}/oauth/authorize?${params}`, cookie(STATE, state, 600));
}

async function callback(request: Request) {
  const params = new URL(request.url).searchParams;
  const state = readCookie(request, STATE);
  if (!state || params.get('state') !== state) return backToProfile('failed');
  if (params.get('error')) return backToProfile('denied');
  // Each permission has its own checkbox on Strava's page, and Liftory needs both.
  const granted = (params.get('scope') ?? '').split(/[ ,]/);
  if (!SCOPES.every((s) => granted.includes(s))) return backToProfile('denied');
  const tokens = await requestTokens({ grant_type: 'authorization_code', code: params.get('code') ?? '' });
  return backToProfile('connected', keepSignedIn(tokens));
}

interface StravaActivity {
  id: number; id_str?: string; name: string; sport_type: string; start_date: string;
  moving_time: number; distance: number; total_elevation_gain: number; device_name?: string | null;
}

/** The runs and rides among the latest 200 activities. */
const activities = (request: Request) =>
  signedIn(request, async (tokens) => {
    const all = await strava<StravaActivity[]>(tokens, '/athlete/activities?per_page=200');
    return json(all.flatMap((a) => {
      const sport = SPORTS[a.sport_type];
      if (!sport) return [];
      return [{
        id: a.id_str ?? String(a.id),
        name: a.name,
        sport,
        startedAt: Date.parse(a.start_date),
        movingSec: a.moving_time,
        meters: a.distance,
        climbMeters: a.total_elevation_gain,
        device: a.device_name ?? null,
      }];
    }));
  });

interface Upload { id: number; id_str?: string; error: string | null; activity_id: number | null }

/** Sends one workout and waits for Strava to turn it into an activity. */
const upload = (request: Request) =>
  signedIn(request, async (tokens) => {
    const { id, name, description, workout } = (await request.json()) as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof description !== 'string' || !workout) {
      throw new Problem(400, 'invalid');
    }
    const form = new FormData();
    form.set('data_type', 'json');
    form.set('sport_type', 'WeightTraining');
    form.set('name', name);
    form.set('description', description);
    form.set('external_id', `liftory-${id}`);
    form.set('file', new Blob([JSON.stringify(workout)], { type: 'application/json' }), `liftory-${id}.json`);

    let result = await strava<Upload>(tokens, '/uploads', { method: 'POST', body: form });
    for (let i = 0; i < 15 && !result.error && !result.activity_id; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      result = await strava<Upload>(tokens, `/uploads/${result.id_str ?? result.id}`);
    }
    // Sending a workout twice is refused with the activity it already became, which is just as good.
    const earlier = /duplicate of\D*(\d+)/.exec(result.error ?? '')?.[1];
    if (result.error && !earlier) {
      console.error(`Strava refused a workout: ${result.error}`);
      throw new Problem(422, 'refused');
    }
    const activityId = earlier ?? result.activity_id;
    return activityId ? json({ activityId: String(activityId) }) : json({ error: 'processing' }, 202);
  });

const disconnect = async (request: Request) => {
  const tokens = unseal(readCookie(request, SESSION) ?? '');
  if (tokens) {
    const { id, secret } = keys();
    const response = await fetch(`${STRAVA}/oauth/revoke`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
      body: new URLSearchParams({ token: tokens.refresh, token_type_hint: 'refresh_token' }),
    });
    await check(response);
  }
  const response = json({});
  response.headers.append('Set-Cookie', cookie(SESSION, '', 0));
  return response;
};

export async function GET(request: Request) {
  const action = actionOf(request);
  try {
    if (action === 'connect') return connect(request);
    if (action === 'callback') return await callback(request);
    if (action === 'activities') return await activities(request);
    return json({ error: 'not-found' }, 404);
  } catch (error) {
    if (action === 'activities') return failed(error);
    if (!(error instanceof Problem)) console.error(error);
    return backToProfile(error instanceof Problem && error.code === 'not-set-up' ? 'not-set-up' : 'failed');
  }
}

export async function POST(request: Request) {
  const action = actionOf(request);
  try {
    // Only Liftory's own pages may send or disconnect.
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).host !== request.headers.get('host')) throw new Problem(403, 'forbidden');
    if (action === 'upload') return await upload(request);
    if (action === 'disconnect') return await disconnect(request);
    return json({ error: 'not-found' }, 404);
  } catch (error) {
    return failed(error);
  }
}

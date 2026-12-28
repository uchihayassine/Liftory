// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '../api/meal';

const CODE = 'كسكسي-very-long';
let answer: () => Response;
let sent: { url: string; init: RequestInit }[];

const gemini = (meal: unknown, finishReason = 'STOP') => () =>
  Response.json({ candidates: [{ finishReason, content: { parts: [{ text: 'thinking', thought: true }, { text: JSON.stringify(meal) }] } }] });

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'secret-key');
  vi.stubEnv('MEAL_CODE', CODE);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sent = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const ask = async (body: unknown = { photo: 'AAAA', language: 'en' }, code = CODE) => {
  const response = await POST(new Request('https://liftory.example/api/meal/', {
    method: 'POST', body: JSON.stringify(body), headers: { 'X-Meal-Code': encodeURIComponent(code) },
  }));
  return [response.status, await response.json()];
};

it('returns the foods with whole numbers', async () => {
  answer = gemini({ name: 'Couscous', items: [{ name: 'Semolina', grams: 249.6, kcal: 281.2 }] });
  expect(await ask()).toEqual([200, { name: 'Couscous', items: [{ name: 'Semolina', grams: 250, kcal: 281 }] }]);
  expect(sent[0]!.url).not.toContain('secret-key');
  expect(String(sent[0]!.init.body)).toContain('"data":"AAAA"');
});

it('never reaches the service without the right code', async () => {
  expect(await ask(undefined, 'wrong')).toEqual([401, { error: 'code' }]);
  expect(await ask(undefined, '')).toEqual([401, { error: 'code' }]);
  expect(sent).toHaveLength(0);
});

it('stays closed until a key and a long enough code are set', async () => {
  vi.stubEnv('MEAL_CODE', 'short');
  expect(await ask(undefined, 'short')).toEqual([503, { error: 'not-set-up' }]);
  vi.stubEnv('MEAL_CODE', '');
  expect(await ask(undefined, '')).toEqual([503, { error: 'not-set-up' }]);
  expect(sent).toHaveLength(0);
});

it('refuses anything that is not a photo', async () => {
  expect(await ask({ photo: 'not base64!', language: 'en' })).toEqual([400, { error: 'invalid' }]);
  expect(await ask({ photo: 'A'.repeat(3_000_001), language: 'en' })).toEqual([400, { error: 'invalid' }]);
  expect(sent).toHaveLength(0);
});

it('tells apart no food, a reached limit and a failure', async () => {
  answer = gemini({ name: '', items: [] });
  expect(await ask()).toEqual([422, { error: 'no-food' }]);
  answer = () => Response.json({}, { status: 429 });
  expect(await ask()).toEqual([429, { error: 'limit' }]);
  answer = () => Response.json({ promptFeedback: { blockReason: 'OTHER' } });
  expect(await ask()).toEqual([502, { error: 'failed' }]);
  answer = gemini({ name: 'Soup', items: [{ name: 'Soup', grams: -5, kcal: 1 }] });
  expect(await ask()).toEqual([502, { error: 'failed' }]);
});

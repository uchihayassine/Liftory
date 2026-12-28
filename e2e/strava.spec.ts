import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { finish, logSet, nav, noSidewaysScroll, skipSetup, startPushDay } from './helpers';

// The server part is replaced by fixed answers, so requests must not go through the service worker.
test.use({ serviceWorkers: 'block' });

const DAY = 86_400_000;
const ACTIVITIES = [
  { id: '11', name: 'Morning Run', sport: 'run', startedAt: Date.now() - DAY, movingSec: 1560, meters: 5000, climbMeters: 32, device: 'Garmin Forerunner 255' },
  { id: '12', name: 'Long way around the lake and home again', sport: 'ride', startedAt: Date.now() - 2 * DAY, movingSec: 5400, meters: 41_200, climbMeters: 310, device: null },
];

async function connect(page: Page) {
  await page.route('**/api/strava/connect/', (r) => r.fulfill({ status: 302, headers: { location: '/profile/?strava=connected' } }));
  await page.route('**/api/strava/activities/', (r) => r.fulfill({ json: ACTIVITIES }));
  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'Connect with Strava' }).click();
  await expect(page.getByRole('button', { name: 'Disconnect' })).toBeVisible();
  await expect(page).toHaveURL(/\/profile\/$/);
}

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
};

test('Strava: connect, see runs and rides, send a workout, disconnect', async ({ page }) => {
  await skipSetup(page);
  await connect(page);
  await accessible(page);

  await nav(page, 'History');
  const run = page.getByTestId('strava-entry').first();
  await expect(run).toContainText('5 km');
  await expect(run).toContainText('5:12 /km');
  await expect(run).toHaveAttribute('href', 'https://www.strava.com/activities/11');
  await noSidewaysScroll(page);
  await accessible(page);
  await page.getByLabel('Search history').fill('ride');
  await expect(page.getByTestId('strava-entry')).toHaveCount(1);
  // The navigation bar hides while typing.
  await page.getByLabel('Search history').blur();

  await startPushDay(page);
  await logSet(page, 1, '62.5', '10');
  await finish(page);
  let sent: { name: string; workout: { sets: unknown[] } } | undefined;
  await page.route('**/api/strava/upload/', (r) => {
    sent = r.request().postDataJSON();
    return r.fulfill({ json: { activityId: '99' } });
  });
  await page.getByRole('button', { name: 'Send to Strava' }).click();
  await expect(page.getByRole('link', { name: 'View on Strava' })).toHaveAttribute('href', 'https://www.strava.com/activities/99');
  expect(sent).toMatchObject({ name: 'Push Day', workout: { sets: [{ exercise_type: 'BARBELL_BENCH_PRESS', repetitions: 10, weight: 62.5 }] } });

  await page.route('**/api/strava/disconnect/', (r) => r.fulfill({ json: {} }));
  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Connect with Strava' })).toBeVisible();
  await nav(page, 'History');
  await expect(page.getByTestId('history-entry')).toHaveCount(1);
  await expect(page.getByTestId('strava-entry')).toHaveCount(0);
});

test('Strava: a cancelled sign-in is explained, and Tunisian fits', async ({ page }) => {
  await skipSetup(page);
  await page.goto('/profile/?strava=denied');
  await expect(page.getByRole('alert').filter({ hasText: 'both permissions' })).toBeVisible();
  await connect(page);
  await page.getByRole('button', { name: 'تونسي' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await noSidewaysScroll(page);
  await page.goto('/history/');
  await expect(page.getByTestId('strava-entry').first()).toContainText('جري');
  await noSidewaysScroll(page);
  await accessible(page);
});

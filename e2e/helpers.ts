import { expect, type Page } from '@playwright/test';

export async function skipSetup(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to lift?' })).toBeVisible();
}

export const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).getByRole('link', { name }).click();

/** Creates the routine "Push Day" with a bench press and starts it. */
export async function startPushDay(page: Page) {
  await nav(page, 'Workout');
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.getByLabel('Name').fill('Push Day');
  await page.getByRole('button', { name: 'Create routine' }).click();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByLabel('Search exercises').fill('barbell bench');
  await page.getByRole('button', { name: /^Barbell Bench Press/ }).click();
  await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  await page.getByRole('button', { name: 'Start this routine' }).click();
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
}

export async function logSet(page: Page, n: number, weight: string, reps: string) {
  await page.getByLabel(`Set ${n} weight in`).fill(weight);
  await page.getByLabel(`Set ${n} reps`).fill(reps);
  await page.getByRole('checkbox', { name: `Set ${n} done` }).click();
  await expect(page.getByRole('checkbox', { name: `Set ${n} done` })).toBeChecked();
}

export async function finish(page: Page) {
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and save' }).click();
  await expect(page.getByText('Workout saved')).toBeVisible();
}

export const savedSets = (page: Page) => page.getByTestId('saved-set');

/** Waits until the app is stored for offline use. */
export const offlineReady = (page: Page) =>
  page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active && !!navigator.serviceWorker.controller);

export const noSidewaysScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

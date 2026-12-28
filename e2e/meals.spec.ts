import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { noSidewaysScroll, skipSetup } from './helpers';

const COUSCOUS = {
  name: 'Couscous with lamb',
  items: [{ name: 'Couscous', grams: 250, kcal: 280 }, { name: 'Lamb', grams: 120, kcal: 350 }],
};
const PHOTO = 'public/icon-512.png';

/** Stands in for the server part. Only the code "right-code" is accepted. */
async function serve(page: Page, reply: { status: number; json: unknown } = { status: 200, json: COUSCOUS }) {
  const sent: { photo: string; language: string }[] = [];
  await page.route('**/api/meal/', async (route) => {
    if (route.request().headers()['x-meal-code'] !== 'right-code') return route.fulfill({ status: 401, json: { error: 'code' } });
    sent.push(route.request().postDataJSON());
    return route.fulfill(reply);
  });
  return sent;
}
const dayTotal = (page: Page) => page.getByTestId('day-kcal');

test('meal: photo, code, corrected portion, saved and counted', async ({ page }) => {
  const sent = await serve(page);
  await skipSetup(page);
  await page.getByRole('link', { name: /Calories today/ }).click();
  await page.getByTestId('meal-camera').setInputFiles(PHOTO);
  await page.getByLabel('Photo code').fill('wrong-code');
  await page.getByRole('button', { name: 'Read the photo' }).click();
  await expect(page.getByText('This code is not right.')).toBeVisible();
  await page.getByLabel('Photo code').fill('right-code');
  await page.getByRole('button', { name: 'Read the photo' }).click();

  await expect(page.getByLabel('Meal name')).toHaveValue('Couscous with lamb');
  expect(sent[0]!.language).toBe('en');
  expect(Buffer.from(sent[0]!.photo, 'base64').subarray(0, 3).toString('hex')).toBe('ffd8ff');
  // Passes through "1" and "12" while typing, and must still land on the right number.
  await page.getByLabel('Grams of food 1').fill('');
  await page.getByLabel('Grams of food 1').pressSequentially('125');
  await expect(page.getByLabel('Calories of food 1')).toHaveValue('140');
  await noSidewaysScroll(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  await page.getByRole('button', { name: 'Save meal' }).click();
  await expect(dayTotal(page)).toHaveText('490 kcal');

  // The code is remembered.
  await page.reload();
  await page.getByTestId('meal-photo').setInputFiles(PHOTO);
  await expect(page.getByLabel('Meal name')).toHaveValue('Couscous with lamb');
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Set a daily goal' }).click();
  await page.getByLabel('Calories per day').fill('2400');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('1,910 kcal left of 2,400 kcal')).toBeVisible();
  await page.goto('/');
  await expect(dayTotal(page)).toHaveText('490 kcal');
});

test('meal: typed by hand, edited, deleted and undone, on another day', async ({ page }) => {
  await skipSetup(page);
  await page.goto('/meals/');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('button', { name: 'Save meal' }).click();
  await expect(page.getByText('Enter the calories as a whole number')).toBeVisible();
  await page.getByLabel('Food 1', { exact: true }).fill('Brik');
  await page.getByLabel('Calories of food 1').fill('٣٢٠');
  await page.getByRole('button', { name: 'Save meal' }).click();
  await expect(dayTotal(page)).toHaveText('320 kcal');
  await page.getByRole('button', { name: /^Brik/ }).click();
  await page.getByLabel('Calories of food 1').fill('400');
  await page.getByRole('button', { name: 'Save meal' }).click();
  await expect(page.getByTestId('meal')).toHaveCount(1);
  await expect(dayTotal(page)).toHaveText('400 kcal');
  await page.getByRole('button', { name: 'Delete Brik' }).click();
  await expect(page.getByText('No meals logged')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(dayTotal(page)).toHaveText('400 kcal');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(dayTotal(page)).toHaveText('0 kcal');
});

test('meal: a photo that cannot be read leaves typing', async ({ page, context }) => {
  await serve(page, { status: 422, json: { error: 'no-food' } });
  await skipSetup(page);
  await page.goto('/meals/');
  await page.getByTestId('meal-photo').setInputFiles(PHOTO);
  await page.getByLabel('Photo code').fill('right-code');
  await page.getByRole('button', { name: 'Read the photo' }).click();
  await expect(page.getByText('No food was found on this photo.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await page.unroute('**/api/meal/');
  await context.setOffline(true);
  await page.getByTestId('meal-photo').setInputFiles(PHOTO);
  await page.getByLabel('Photo code').fill('right-code');
  await page.getByRole('button', { name: 'Read the photo' }).click();
  await expect(page.getByText('Reading a photo needs the internet.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Type it in' }).click();
  await expect(page.getByLabel('Calories of food 1')).toBeVisible();
});

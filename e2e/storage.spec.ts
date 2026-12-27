import { expect, test } from '@playwright/test';
import { finish, logSet, skipSetup, startPushDay } from './helpers';

test('a failed save is shown at once and clears after the next good one', async ({ page }) => {
  await skipSetup(page);
  await startPushDay(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    Object.assign(window, { repair: () => { IDBObjectStore.prototype.put = put; } });
  });
  await page.getByLabel('Set 1 weight in').fill('60');
  await expect(page.getByText('out of storage')).toBeVisible();

  await page.evaluate(() => (window as unknown as { repair: () => void }).repair());
  await logSet(page, 1, '60', '10');
  await expect(page.getByText('out of storage')).toBeHidden();
  await finish(page);
});

test('a removed set can be put back, and a deleted workout too', async ({ page }) => {
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '60', '10');
  await page.getByLabel(/^Set 1 options/).click();
  await page.getByRole('button', { name: 'Remove set' }).click();
  await expect(page.getByTestId('set-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByLabel('Set 1 weight in')).toHaveValue('60');
  await finish(page);

  await page.getByRole('button', { name: 'Delete workout' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete workout' }).click();
  await expect(page.getByText('No workouts yet')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('history-entry')).toHaveCount(1);
});

import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { finish, logSet, nav, noSidewaysScroll, offlineReady, savedSets, skipSetup, startPushDay } from './helpers';

// The numbers follow the acceptance tests on page 7 of the handoff brief.

test('01 first start: setup, theme, photo, reload and reduced motion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByLabel('Name (optional)').fill('Sam');
  await page.getByLabel('Body weight in kg').fill('75,5');
  await page.getByRole('button', { name: 'Light' }).click();
  await page.getByTestId('photo-input').setInputFiles('public/icon-512.png');
  await expect(page.getByAltText('Gym photo 1')).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole('button', { name: 'Start lifting' }).click();

  await expect(page.getByRole('heading', { name: 'Hello Sam' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello Sam' })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/light/);
  await expect(page.getByText('75.5 kg')).toBeVisible();
  await expect(page.getByText('Your story starts here')).toBeVisible();
  await expect(page.getByRole('img', { name: '0 of 3 workouts this week' })).toBeVisible();

  const photo = page.getByTestId('gym-background').locator('img');
  await expect(photo).toBeVisible();
  const animation = () => photo.evaluate((el) => getComputedStyle(el).animationName);
  expect(await animation()).toBe('drift');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(animation).toBe('none');
});

test('02 routine, log, repeat with a new weight, history unchanged', async ({ page }) => {
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '60', '10');
  await logSet(page, 2, '60', '8');
  await logSet(page, 3, '60', '8');
  await finish(page);
  const original = ['160 kg × 10', '260 kg × 8', '360 kg × 8'];
  await expect(savedSets(page)).toHaveText(original);

  await page.getByRole('button', { name: 'Repeat' }).click();
  await expect(page.getByTestId('previous')).toHaveText(['60 × 10', '60 × 8', '60 × 8']);
  await logSet(page, 1, '62.5', '8');
  await finish(page);
  await expect(savedSets(page)).toHaveText(['162.5 kg × 8']);

  await nav(page, 'History');
  await expect(page.getByTestId('history-entry')).toHaveCount(2);
  await page.getByTestId('history-entry').last().click();
  await expect(savedSets(page)).toHaveText(original);
});

test('03 offline: timer in the background, reload mid-session', async ({ page, context }) => {
  await page.clock.install();
  await skipSetup(page);
  await offlineReady(page);
  await context.setOffline(true);
  await startPushDay(page);
  await logSet(page, 1, '60', '10');
  await expect(page.getByTestId('rest-left')).toHaveText(/1:(30|29|28)/);

  // The device sleeps for 30 seconds: no timers run, only the clock moves on.
  await page.clock.fastForward(30_000);
  await expect(page.getByTestId('rest-left')).toHaveText(/^(1:00|0:5\d)$/);

  await page.getByLabel('Set 2 weight in').fill('60');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Set 1 done' })).toBeChecked();
  await expect(page.getByLabel('Set 1 weight in')).toHaveValue('60');
  await expect(page.getByLabel('Set 2 weight in')).toHaveValue('60');
  await expect(page.getByTestId('rest-left')).toHaveText(/^0:[3-5]\d$/);
  await expect(page.getByTestId('elapsed')).toHaveText(/^0:[3-5]\d$/);

  // Every screen opens without a connection, also after a fresh load.
  for (const path of ['/', '/history/', '/progress/', '/profile/', '/exercises/', '/exercises/detail/?id=bb-bench', '/workout/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
  }
  await finish(page);
});

test('04 double finish, volume, edit, units and export', async ({ page }) => {
  await skipSetup(page);
  await page.getByRole('button', { name: 'Log weight' }).click();
  await page.getByLabel('Weight in kg').fill('75');
  await page.getByRole('button', { name: 'Save' }).click();

  await startPushDay(page);
  await logSet(page, 1, '62.5', '10');
  await logSet(page, 2, '62.5', '9');
  await logSet(page, 3, '62.5', '8');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and save' }).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect(page.getByTestId('volume')).toHaveText('1,687.5 kg');
  await nav(page, 'History');
  await expect(page.getByTestId('history-entry')).toHaveCount(1);

  await page.getByTestId('history-entry').click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Set 3 reps').fill('10');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByTestId('volume')).toHaveText('1,812.5 kg');
  await nav(page, 'Progress');
  await page.getByRole('button', { name: 'Volume' }).click();
  await page.getByText('Show as table').first().click();
  await expect(page.getByRole('cell', { name: '1,812.5' })).toBeVisible();

  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'lb', exact: true }).click();
  await nav(page, 'History');
  await page.getByTestId('history-entry').click();
  await expect(savedSets(page).first()).toContainText('137.79 lb × 10');
  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'kg', exact: true }).click();

  // Phones use the share sheet, which a test cannot open, so the download path is checked.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const path = await (await download).path();
  const backup = JSON.parse(await readFile(path, 'utf8'));
  expect(backup.routines).toHaveLength(1);
  expect(backup.sessions).toHaveLength(1);
  expect(backup.sessions[0].exercises[0].sets.map((s: { loadKg: number }) => s.loadKg)).toEqual([62.5, 62.5, 62.5]);
  expect(backup.bodyWeights).toMatchObject([{ kg: 75 }]);

  // A new device: empty, then restored from the file.
  await page.evaluate(() => new Promise((done) => {
    const request = indexedDB.deleteDatabase('liftory');
    request.onsuccess = done;
  }));
  await page.goto('/');
  await page.getByTestId('restore-input').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await nav(page, 'History');
  await expect(page.getByTestId('history-entry')).toHaveCount(1);
});

test('05 layouts in both themes, keyboard, large text and a missing image', async ({ page }) => {
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '102.5', '10');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => localStorage.setItem('liftory-theme', t), theme);
    for (const path of ['/', '/history/', '/workout/', '/progress/', '/profile/', '/exercises/']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
      await expect(page.locator('html')).toHaveClass(new RegExp(theme));
      await noSidewaysScroll(page);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(violations.map((v) => `${path} ${theme}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
    }
  }

  await page.goto('/workout/');
  await page.addStyleTag({ content: 'html { font-size: 24px }' });
  await noSidewaysScroll(page);
  const reps = page.getByLabel('Set 2 reps');
  await reps.focus();
  await expect(reps).toBeInViewport();
  await page.keyboard.type('9');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: 'Set 2 done' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Set 2 done' })).toBeChecked();

  // A damaged photo falls back to the gradient and the workout stays available.
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('liftory');
    open.onsuccess = () => {
      const tx = open.result.transaction('photos', 'readwrite');
      tx.objectStore('photos').put({ id: 'x', blob: new Blob(['nope'], { type: 'image/jpeg' }), order: 0, x: 50, y: 50 });
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Resume workout' }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('gym-background').locator('img')).toHaveCount(0);
});

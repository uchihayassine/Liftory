import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { logSet, nav, noSidewaysScroll, skipSetup, startPushDay } from './helpers';

test('Tunisian: chosen at the start, kept after a reload, and back to English', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'تونسي' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: 'هيّا نبداو' }).click();
  await page.getByRole('button', { name: 'فوّت' }).click();
  await expect(page.getByRole('heading', { name: 'حاضر للتمرين؟' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'حاضر للتمرين؟' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar-TN');

  await page.goto('/profile/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Preferences' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('Tunisian: a workout survives the change, and every screen fits and is accessible', async ({ page }) => {
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '62.5', '10');
  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'تونسي' }).click();
  for (const path of ['/', '/history/', '/workout/', '/progress/', '/profile/', '/meals/', '/exercises/', '/exercises/detail/?id=bb-bench']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await noSidewaysScroll(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(violations.map((v) => `${path}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  }

  await page.goto('/workout/');
  await expect(page.getByRole('checkbox', { name: 'سيري 1 كملت' })).toBeChecked();
  await page.getByRole('button', { name: 'كمّلت', exact: true }).click();
  await page.getByRole('button', { name: 'كمّل وسجّل' }).click();
  await expect(page.getByText('الحصّة تسجّلت')).toBeVisible();
  await expect(page.getByTestId('volume')).toContainText('625 kg');
});

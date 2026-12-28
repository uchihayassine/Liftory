import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import { logSet, offlineReady, skipSetup, startPushDay } from './helpers';

const TYPES: Record<string, string> = { '.html': 'text/html', '.txt': 'text/plain', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

/** Serves the built app, and can put a next version of it online. */
const test = base.extend<{ site: { url: string; publishNext: () => void } }>({
  site: async ({}, provide) => {
    const next = mkdtempSync(path.join(tmpdir(), 'liftory-'));
    cpSync('out', next, { recursive: true });
    const sw = path.join(next, 'sw.js');
    writeFileSync(sw, readFileSync(sw, 'utf8').replace(/liftory-app-\w+/, 'liftory-app-next'));
    let root = 'out';
    const server = createServer((request, response) => {
      let file = path.join(root, decodeURIComponent(new URL(request.url!, 'http://x').pathname));
      if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!existsSync(file)) return void response.writeHead(404).end();
      response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    });
    await new Promise<void>((done) => server.listen(0, done));
    await provide({ url: `http://localhost:${(server.address() as AddressInfo).port}/`, publishNext: () => { root = next; } });
    server.closeAllConnections();
    server.close();
    rmSync(next, { recursive: true });
  },
});
const versions = (page: Page) => page.evaluate(() => caches.keys());
const waiting = (page: Page) => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting);
const setHidden = (page: Page, hidden: boolean) => page.evaluate((value) => {
  Object.defineProperty(document, 'hidden', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

test.use({ baseURL: async ({ site }, provide) => provide(site.url) });

test('a new version shows up right after opening, with the workout intact', async ({ page, site }) => {
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '60', '10');
  await offlineReady(page);
  site.publishNext();
  await page.reload();
  await expect.poll(() => versions(page).catch(() => [])).toEqual(['liftory-app-next']);
  await expect(page.getByRole('checkbox', { name: 'Set 1 done' })).toBeChecked();
  await expect(page.getByLabel('Set 1 weight in')).toHaveValue('60');
});

test('a new version never interrupts a workout, and comes in once Liftory is out of sight', async ({ page, site }) => {
  await skipSetup(page);
  await startPushDay(page);
  await offlineReady(page);
  site.publishNext();
  await page.evaluate(async () => { (window as { same?: boolean }).same = true; await (await navigator.serviceWorker.ready).update(); });
  await expect.poll(() => waiting(page)).toBe(true);
  const same = () => page.evaluate(() => !!(window as { same?: boolean }).same).catch(() => true);

  await setHidden(page, true);
  await page.waitForTimeout(500);
  expect(await same()).toBe(true);
  await setHidden(page, false);
  await page.getByRole('button', { name: 'Discard workout' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard workout' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await same()).toBe(true);

  await setHidden(page, true);
  await expect.poll(same).toBe(false);
  await expect.poll(() => versions(page).catch(() => [])).toEqual(['liftory-app-next']);
});

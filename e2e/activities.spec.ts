import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { finish, logSet, nav, noSidewaysScroll, skipSetup, startPushDay } from './helpers';

// 0.01 degrees north is 1.112 km, here in 5 minutes.
const point = (minute: number, ele: number) =>
  `<trkpt lat="${50 + minute * 0.002}" lon="10"><ele>${ele}</ele><time>2026-12-01T07:${String(minute).padStart(2, '0')}:00Z</time></trkpt>`;
const gpx = (type: string, name = 'Morning Run') => Buffer.from(
  `<?xml version="1.0" encoding="UTF-8"?><gpx creator="StravaGPX" version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><metadata><time>2026-12-01T07:00:00Z</time></metadata><trk><name>${name}</name><type>${type}</type><trkseg>${Array.from({ length: 26 }, (_, i) => point(i, 100 + i)).join('')}</trkseg></trk></gpx>`,
);
// Strava's own TCX files start with spaces.
const TCX = Buffer.from(
  '          <?xml version="1.0" encoding="UTF-8"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>2026-12-02T16:00:00Z</Id><Lap StartTime="2026-12-02T16:00:00Z"><TotalTimeSeconds>5400</TotalTimeSeconds><DistanceMeters>41200</DistanceMeters><Track><Trackpoint><Time>2026-12-02T16:00:00Z</Time><DistanceMeters>0</DistanceMeters></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>',
);

const choose = (page: Page, ...files: [name: string, buffer: Buffer][]) =>
  page.getByTestId('activity-input').setInputFiles(files.map(([name, buffer]) => ({ name, buffer, mimeType: 'application/octet-stream' })));

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
};

test('runs and rides: added from files, removed and put back', async ({ page }) => {
  await skipSetup(page);
  await nav(page, 'History');
  await page.getByRole('button', { name: 'Add a run or ride' }).click();
  await accessible(page);
  await choose(page, ['Morning_Run.gpx.gz', gzipSync(gpx('running'))], ['Evening_Ride.tcx', TCX], ['notes.txt', Buffer.from('hello')], ['Swim.gpx', gpx('swimming')]);
  await expect(page.getByRole('alert')).toContainText('notes.txt could not be read');
  await expect(page.getByRole('alert')).toContainText('Swim.gpx is not a run or a ride');
  await page.getByRole('button', { name: 'Close' }).click();

  const [ride, run] = [page.getByTestId('activity-entry').first(), page.getByTestId('activity-entry').last()];
  await expect(ride).toContainText('Evening Ride');
  await expect(ride).toContainText('41.2 km');
  await expect(ride).toContainText('27.5 km/h');
  await expect(run).toContainText('Morning Run');
  await expect(run).toContainText('5.6 km');
  await expect(run).toContainText('25 min');
  await noSidewaysScroll(page);
  await accessible(page);

  await run.getByRole('button', { name: 'Remove Morning Run' }).click();
  await expect(page.getByTestId('activity-entry')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('activity-entry')).toHaveCount(2);

  await nav(page, 'Profile');
  await page.getByRole('button', { name: 'تونسي' }).click();
  await page.goto('/history/');
  await expect(page.getByTestId('activity-entry').last()).toContainText('جري');
  await page.getByRole('button', { name: 'زيد جري ولّا بيسكلات' }).click();
  await noSidewaysScroll(page);
  await accessible(page);
});

test('a finished workout: saved as a FIT file, which can be read back, and copied as text', async ({ page, context, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Phones get the share sheet, which a test cannot press.
  if (isMobile) await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  await skipSetup(page);
  await startPushDay(page);
  await logSet(page, 1, '62.5', '10');
  await finish(page);
  await page.getByRole('button', { name: 'Send to Strava' }).click();
  await accessible(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save workout file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^liftory-workout-.*\.fit$/);
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(8, 12).toString()).toBe('.FIT');
  await page.getByRole('button', { name: 'Copy sets as text' }).click();
  await expect(page.getByText('Sets copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1x10 Barbell Bench Press 62.5 kg');

  // The app reads FIT files, and knows that this one is not a run.
  await page.getByRole('button', { name: 'Close' }).click();
  await nav(page, 'History');
  await page.getByRole('button', { name: 'Add a run or ride' }).click();
  await choose(page, ['workout.fit', bytes]);
  await expect(page.getByRole('alert')).toContainText('workout.fit is not a run or a ride');
});

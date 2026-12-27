import Dexie from 'dexie';
import { expect, it } from 'vitest';

it('keeps everything saved by the first version, and shows photos in color', async () => {
  const old = new Dexie('liftory');
  old.version(1).stores({
    settings: 'id', exercises: 'id', routines: 'id', sessions: 'id, startedAt', active: 'key', bodyWeights: 'id', photos: 'id, order',
  });
  await old.table('settings').put({ id: 'me', name: 'Sam', unit: 'lb', photoMono: true });
  await old.table('bodyWeights').put({ id: '2026-12-01', kg: 74, updatedAt: 1 });
  old.close();

  const { db, getSettings } = await import('@/lib/db');
  expect(await getSettings()).toMatchObject({ name: 'Sam', unit: 'lb', photoMono: false });
  expect(await db.bodyWeights.toArray()).toHaveLength(1);
});

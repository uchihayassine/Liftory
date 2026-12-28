import { db, newId } from './db';

const MAX_SIDE = 1600;

/** Shrinks a picture and re-encodes it, which also drops its location and other metadata. */
export async function shrink(file: File, maxSide = MAX_SIDE): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    // JPEG, because Safari cannot encode WebP.
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Could not encode the photo');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Returns the names of files that could not be read as pictures. */
export async function addPhotos(files: File[]) {
  const failed: string[] = [];
  const blobs: Blob[] = [];
  for (const file of files) {
    try {
      blobs.push(await shrink(file));
    } catch {
      failed.push(file.name);
    }
  }
  await db.transaction('rw', db.photos, async () => {
    const last = await db.photos.orderBy('order').last();
    const start = (last?.order ?? -1) + 1;
    await db.photos.bulkAdd(blobs.map((blob, i) => ({ id: newId(), blob, order: start + i, x: 50, y: 40 })));
  });
  return failed;
}

export const swapPhotos = (a: string, b: string) =>
  db.transaction('rw', db.photos, async () => {
    const [first, second] = await db.photos.bulkGet([a, b]);
    if (!first || !second) return;
    await db.photos.bulkPut([{ ...first, order: second.order }, { ...second, order: first.order }]);
  });

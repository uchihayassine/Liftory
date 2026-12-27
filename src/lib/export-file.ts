import { createBackup } from './backup';
import { dayKey } from './dates';
import { saveSettings } from './db';

/** Returns false when the share sheet was closed without saving. */
export async function exportBackup(includePhotos: boolean) {
  const json = JSON.stringify(await createBackup(includePhotos), null, 1);
  const name = `liftory-backup-${dayKey(Date.now())}.json`;
  const file = new File([json], name, { type: 'application/json' });

  // Home Screen apps on iPhone cannot download files, but their share sheet has "Save to Files".
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      download(file);
    }
  } else {
    download(file);
  }
  await saveSettings({ lastExportAt: Date.now() });
  return true;
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

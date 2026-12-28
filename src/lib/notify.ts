import { t } from '@/i18n';
import { useSyncExternalStore } from 'react';

export interface Toast { id: number; text: string; undo?: () => unknown }
interface State { toast: Toast | null; saveFailed: string | null }

let state: State = { toast: null, saveFailed: null };
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const useNotices = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );

export function toast(text: string, undo?: () => unknown) {
  clearTimeout(timer);
  set({ toast: { id: nextId++, text, undo } });
  timer = setTimeout(() => set({ toast: null }), undo ? 7000 : 3500);
}

export const dismissToast = () => set({ toast: null });

/**
 * Runs a write to the device. A failure is shown at once in a banner that stays until a later
 * write succeeds. Resolves to undefined when the write failed.
 */
export async function save<T>(write: PromiseLike<T>): Promise<T | undefined> {
  try {
    const result = await write;
    if (state.saveFailed) set({ saveFailed: null });
    return result;
  } catch (error) {
    console.error(error);
    const full = error instanceof Error && /quota/i.test(`${error.name} ${error.message}`);
    set({
      saveFailed: full
        ? t('Your last change was not saved because this device is out of storage. Free up space, then try again.')
        : t('Your last change was not saved. Try again, and export a backup if this keeps happening.'),
    });
    return undefined;
  }
}

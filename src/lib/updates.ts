import { getActive } from './db';

const CHECK_MS = 30 * 60_000;

/**
 * Turns on offline support and brings in new versions. A new version downloads in the background and takes
 * over at a moment that disturbs nobody: right after opening, before the first tap, or while Liftory is out
 * of sight with no workout in progress and no dialog open. Taking over reloads every open Liftory window.
 */
export function startUpdates() {
  const sw = navigator.serviceWorker;
  if (process.env.NODE_ENV !== 'production' || !sw) return;
  let registration: ServiceWorkerRegistration | undefined;
  let checked = Date.now();
  // The very first install also takes control, and there is nothing to reload then.
  let replacing = !!sw.controller;

  // The browser's own record of this (navigator.userActivation) survives a reload, so it cannot tell.
  let untouched = true;
  const touch = () => { untouched = false; };
  addEventListener('pointerdown', touch, { once: true, capture: true });
  addEventListener('keydown', touch, { once: true, capture: true });

  async function apply() {
    const waiting = registration?.waiting;
    if (!waiting || !sw.controller) return;
    const outOfSight = document.hidden && !document.querySelector('[role=dialog]') && !(await getActive());
    if (untouched || outOfSight) waiting.postMessage('take-over');
  }

  sw.addEventListener('controllerchange', () => {
    if (replacing) location.reload();
    replacing = true;
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - checked > CHECK_MS) {
      checked = Date.now();
      // Fails without a connection, and the next check tries again.
      registration?.update().catch(() => {});
    }
    void apply();
  });

  sw.register('/sw.js').then((r) => {
    registration = r;
    const follow = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => void apply());
    follow(r.installing);
    r.addEventListener('updatefound', () => follow(r.installing));
    void apply();
  }).catch((e) => console.error('Offline support is off', e));
}

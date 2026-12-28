import { useSyncExternalStore } from 'react';

const CHECK_EVERY_MS = 30 * 60 * 1000;
const RESUME_KEY = 'azul-palace-resume-v1';

let updateReady = false;
const listeners = new Set<() => void>();

/**
 * Registers the offline service worker and watches for new releases. A tab can stay open for days,
 * so it also checks each time the player comes back to it.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  // The very first visit also gets a controller, but it already runs the newest version
  let hadController = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      updateReady = true;
      listeners.forEach((fn) => fn());
    }
    hadController = true;
  });

  navigator.serviceWorker
    .register('/sw.js')
    .then((registration) => {
      const check = () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', check);
      window.setInterval(check, CHECK_EVERY_MS);
    })
    .catch(() => {});
}

/** True once a newer version is downloaded and a reload would show it. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => updateReady,
    () => false
  );
}

/** Where to return to after the reload: an online table's code, or 'local' for the game on this device. */
export function reloadForUpdate(resume: string | null): void {
  try {
    if (resume) sessionStorage.setItem(RESUME_KEY, resume);
  } catch {
    // Without storage the player lands on the home screen, where the game can be continued
  }
  window.location.reload();
}

export function readResume(): string | null {
  try {
    return sessionStorage.getItem(RESUME_KEY);
  } catch {
    return null;
  }
}

export function clearResume(): void {
  try {
    sessionStorage.removeItem(RESUME_KEY);
  } catch {
    // Nothing was stored
  }
}

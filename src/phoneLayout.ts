import { useSyncExternalStore } from 'react';

/** Phones and upright tablets: one column, with the whole table fitted to the screen */
const PHONE_QUERY = '(width < 64rem)';
const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (height < 32rem)';

const subscribe = (query: string) => (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia(query);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};

export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe(PHONE_QUERY),
    () => (typeof window !== 'undefined' ? window.matchMedia(PHONE_QUERY).matches : false),
    () => false
  );
}

export function useIsLandscapePhone(): boolean {
  return useSyncExternalStore(
    subscribe(LANDSCAPE_PHONE_QUERY),
    () => (typeof window !== 'undefined' ? window.matchMedia(LANDSCAPE_PHONE_QUERY).matches : false),
    () => false
  );
}

import { useSyncExternalStore } from 'react';

export const useMedia = (query: string): boolean =>
  useSyncExternalStore(
    (notify) => {
      const media = globalThis.matchMedia(query);
      media.addEventListener('change', notify);
      return () => {
        media.removeEventListener('change', notify);
      };
    },
    () => globalThis.matchMedia(query).matches,
  );

/** Wide enough for the text and a large map side by side. */
export const useDesk = (): boolean => useMedia('(min-width: 1100px)');

export const useReducedMotion = (): boolean => useMedia('(prefers-reduced-motion: reduce)');

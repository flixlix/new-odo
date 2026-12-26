/** Milliseconds after a key within which a change on the page counts as its effect. */
const KEY_ECHO = 100;

let lastKey = Number.NEGATIVE_INFINITY;
globalThis.addEventListener(
  'keydown',
  () => {
    lastKey = performance.now();
  },
  { capture: true, passive: true },
);

/** Whether the rider asked their device for less motion. */
export const calm = (): boolean => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether to jump instead of glide. Keys repeat faster than anything could glide after them. */
export const abrupt = (): boolean => calm() || performance.now() - lastKey < KEY_ECHO;

/** Has to be asked for each time, because CSS has no say in scrolling that a script starts. */
export const scrolling = (): ScrollBehavior => (abrupt() ? 'instant' : 'smooth');

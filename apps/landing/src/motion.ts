const query = globalThis.matchMedia('(prefers-reduced-motion: reduce)');

/** Whether the visitor asked their device for less motion. */
export const calm = (): boolean => query.matches;

type Clock = { paused: boolean };

/** One switch for everything that moves by itself. */
export const clock: Clock = { paused: calm() };

export const setPaused = (paused: boolean): void => {
  clock.paused = paused;
  document.documentElement.classList.toggle('paused', paused);
};

query.addEventListener('change', () => {
  setPaused(calm());
});

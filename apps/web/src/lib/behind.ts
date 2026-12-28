/** Where sheets come from the bottom. The same width as in styles.css. */
const PHONE = '(max-width: 719px) and (prefers-reduced-motion: no-preference)';
/** As long as the sheet itself takes, so that both move as one. */
const ARRIVE = 320;
const LEAVE = 220;
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** How far the page steps back: pixels down, scale and pixels of corner. */
const FLAT = { drop: 0, radius: 0, scale: 1 };
const BACK = { drop: 14, radius: 12, scale: 0.94 };

let running: Animation | null = null;

const shapeOf = ({ drop, radius, scale }: typeof FLAT, top: number): Keyframe => ({
  // Only what is on the screen gets corners, however long the page is.
  clipPath: `inset(${top}px 0px calc(100% - ${top}px - 100lvh) round ${radius}px)`,
  transform: `translateY(${drop}px) scale(${scale})`,
});

/** From wherever the page is right now, because a sheet can close before it has arrived. */
const move = (page: HTMLElement, to: Keyframe, duration: number): Animation => {
  const { clipPath, transform } = getComputedStyle(page);
  const from = running === null ? shapeOf(FLAT, globalThis.scrollY) : { clipPath, transform };
  running?.cancel();
  running = page.animate([from, to], { duration, easing: EASE, fill: 'forwards' });
  return running;
};

/** The page steps back behind a sheet on a phone. Returns what brings it forward again. */
export const stepBack = (): (() => void) | undefined => {
  const page = document.querySelector<HTMLElement>('#root');
  if (page === null || !globalThis.matchMedia(PHONE).matches) {
    return undefined;
  }
  const top = globalThis.scrollY;
  page.style.transformOrigin = `50% ${top}px`;
  document.documentElement.classList.add('stepped-back');
  move(page, shapeOf(BACK, top), ARRIVE);
  return () => {
    const forward = move(page, shapeOf(FLAT, top), LEAVE);
    forward.addEventListener('finish', () => {
      // Nothing may stay behind, or whatever is fixed would hang on the page instead of the window.
      forward.cancel();
      running = null;
      page.style.transformOrigin = '';
      document.documentElement.classList.remove('stepped-back');
    });
  };
};

/** Pixels in a rem on a screen of ordinary size. */
const ORDINARY = 16;

/** How much larger everything is on a very large screen. For what CSS cannot size, such as the lines on the map. */
export const enlarged = (): number =>
  Math.max(1, Number(getComputedStyle(document.documentElement).fontSize.replace('px', '')) / ORDINARY);

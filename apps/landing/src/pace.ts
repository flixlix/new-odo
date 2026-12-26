import { learnFrom } from '@odo/engine';

import { find } from './dom.ts';

/** What odo predicted for the ride of the tour, in minutes. */
const PREDICTED = 126;
/** The end of the bars, in minutes. They start at zero, but nobody is that fast. */
const LONGEST = 190;
const SHORTEST = 70;

const NEW_RIDER = { capacity: 1, rides: 0, speed: 1, trafficTolerance: 0, unpavedTaste: 0 };

const spell = (minutes: number): string => {
  const whole = Math.round(minutes);
  return `${Math.floor(whole / 60)} h ${whole % 60} m`;
};

/** What odo would predict for the same ride after hearing how long it took. */
export const nextPrediction = (minutes: number): number => {
  const { speed } = learnFrom(
    NEW_RIDER,
    { disliked: [], effort: 0, enjoyment: 4, liked: [], minutes },
    { duration: PREDICTED * 60, unpavedShare: 0.41 },
  );
  return PREDICTED / speed;
};

export const startPace = (): void => {
  const slider = find('#took', HTMLInputElement);
  const next = find('.next', HTMLElement);
  const show = (): void => {
    if (slider.valueAsNumber < SHORTEST) {
      slider.value = String(SHORTEST);
    }
    const minutes = slider.valueAsNumber;
    const predicted = nextPrediction(minutes);
    slider.style.setProperty('--w', String(minutes / LONGEST));
    slider.setAttribute('aria-valuetext', spell(minutes));
    next.style.setProperty('--w', String(predicted / LONGEST));
    find('[data-took]', HTMLElement).textContent = spell(minutes);
    find('[data-next]', HTMLElement).textContent = spell(predicted);
  };
  slider.addEventListener('input', show);
  show();
};

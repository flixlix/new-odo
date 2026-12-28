import { find } from './find.ts';
import { GRAPH, HIGHEST, LOWEST, MAP } from './scale.ts';

// Pointing at the graph shows the same place on the map, as in the app.

type Point = readonly [x: number, y: number];

const pointsOf = (selector: string): readonly Point[] =>
  (document.querySelector(selector)?.getAttribute('d') ?? '')
    .slice(1)
    .split('L')
    .map((pair) => {
      const [x = 0, y = 0] = pair.split(' ').map(Number);
      return [x, y];
    });

// Both lines were drawn from the same places along the way, one point each.
const heights = pointsOf('.graph .ridge');
const places = pointsOf('.map .core');

const card = find('.card');
const here = find('.here');
const mark = find('.mark');
const there = find('.there');
const readout = find('.readout');
const slider = document.querySelector<HTMLInputElement>('.graphs input');

const KILOMETRES = 28.37;
const NINE = 9 * 60;
const MINUTES = 126;

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** Kilometre, time and height after a share of the way. */
const factsAt = (share: number, y: number): readonly string[] => {
  const time = Math.round(NINE + share * MINUTES);
  const level = (GRAPH.height - 1 - y) / (GRAPH.height - 4);
  return [
    `${(share * KILOMETRES).toFixed(1)} km`,
    `${Math.floor(time / 60)}:${twoDigits(time % 60)}`,
    `${Math.round(LOWEST + level * (HIGHEST - LOWEST))} m`,
  ];
};

const point = (share: number): void => {
  const at = Math.round(share * (places.length - 1));
  const [graphX, graphY] = heights[at] ?? [0, 0];
  const [mapX, mapY] = places[at] ?? [0, 0];
  mark.style.transform = `translate(${(graphX / GRAPH.width) * 100}%)`;
  here.style.transform = `translate(${(graphX / GRAPH.width) * 100}%, ${(graphY / GRAPH.height) * 100}%)`;
  there.style.transform = `translate(${(mapX / MAP.width + 0.5) * 100}%, ${(mapY / MAP.height + 0.5) * 100}%)`;
  const facts = factsAt(share, graphY);
  readout.replaceChildren(
    ...facts.map((fact) => {
      const part = document.createElement('span');
      part.textContent = fact;
      return part;
    }),
  );
  slider?.setAttribute('aria-valuetext', facts.join(', '));
  card.dataset['pointed'] = '';
};

const leave = (): void => {
  delete card.dataset['pointed'];
};

slider?.addEventListener('input', () => {
  point(slider.valueAsNumber / Number(slider.max));
});
slider?.addEventListener('pointermove', (event) => {
  const { left, width } = slider.getBoundingClientRect();
  point(Math.min(1, Math.max(0, (event.clientX - left) / width)));
});
for (const event of ['pointerleave', 'pointercancel', 'blur']) {
  slider?.addEventListener(event, leave);
}

import type { Stop } from '@odo/contract';

/** What to call a place nobody has named on the map. */
export const UNNAMED: Readonly<Record<Exclude<Stop, 'none'>, string>> = {
  cafe: 'the Café',
  swim: 'the Lake',
  viewpoint: 'the Viewpoint',
  water: 'the Fountain',
};

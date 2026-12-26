import type { Avoidance, Bike, Priority, RiderLevel } from '@odo/contract';

import type { Option } from '#web/components/controls.tsx';

export const BIKES: readonly Option<Bike>[] = [
  { label: 'Road', value: 'road' },
  { label: 'Gravel', value: 'gravel' },
  { label: 'Mountain', value: 'mountain' },
  { label: 'City', value: 'city' },
  { label: 'E-bike', value: 'ebike' },
];

export const LEVELS: readonly Option<RiderLevel>[] = [
  { hint: 'I ride now and then', label: 'Just starting', value: 'beginner' },
  { hint: 'I ride most weeks', label: 'Regular', value: 'intermediate' },
  { hint: 'I train and like long days', label: 'Sporty', value: 'advanced' },
  { hint: 'I race, or could', label: 'Expert', value: 'expert' },
];

export const PRIORITIES: readonly Option<Priority>[] = [
  { label: 'Nature', value: 'nature' },
  { label: 'Flow', value: 'flow' },
  { label: 'Viewpoints', value: 'viewpoints' },
  { label: 'Café stops', value: 'cafes' },
  { label: 'Challenge', value: 'challenge' },
  { label: 'Safety', value: 'safety' },
];

export const AVOIDANCES: readonly Option<Avoidance>[] = [
  { label: 'Traffic', value: 'traffic' },
  { label: 'Climbs', value: 'climbs' },
  { label: 'Gravel', value: 'gravel' },
  { label: 'Cobblestones', value: 'cobblestones' },
  { label: 'Headwind', value: 'headwind' },
];

import type {
  Avoidance,
  Bike,
  Elevation,
  Priority,
  RiderLevel,
  Stop,
  SurfacePreference,
} from '@odo/contract';
import { Coffee, Leaf, Mountain, Shield, TrendingUp, Waves } from 'lucide-react';

import type { Option } from '#web/components/controls.tsx';

export const BIKES: readonly Option<Bike>[] = [
  { hint: 'Light, fast and on tarmac', label: 'Road', value: 'road' },
  { hint: 'Tarmac and forest tracks alike', label: 'Gravel', value: 'gravel' },
  { hint: 'Trails, roots and steep bits', label: 'Mountain', value: 'mountain' },
  { hint: 'Upright, for getting around', label: 'City', value: 'city' },
  { hint: 'With a little help uphill', label: 'E-bike', value: 'ebike' },
];

export const LEVELS: readonly Option<RiderLevel>[] = [
  { hint: 'I ride now and then', label: 'Just starting', value: 'beginner' },
  { hint: 'I ride most weeks', label: 'Regular', value: 'intermediate' },
  { hint: 'I train and like long days', label: 'Sporty', value: 'advanced' },
  { hint: 'I race, or could', label: 'Expert', value: 'expert' },
];

export const PRIORITIES: readonly Option<Priority>[] = [
  { icon: Leaf, label: 'Nature', value: 'nature' },
  { icon: Waves, label: 'Flow', value: 'flow' },
  { icon: Mountain, label: 'Viewpoints', value: 'viewpoints' },
  { icon: Coffee, label: 'Café stops', value: 'cafes' },
  { icon: TrendingUp, label: 'Challenge', value: 'challenge' },
  { icon: Shield, label: 'Safety', value: 'safety' },
];

export const AVOIDANCES: readonly Option<Avoidance>[] = [
  { label: 'Traffic', value: 'traffic' },
  { label: 'Climbs', value: 'climbs' },
  { label: 'Gravel', value: 'gravel' },
  { label: 'Cobblestones', value: 'cobblestones' },
  { label: 'Headwind', value: 'headwind' },
];

export const ELEVATION_LABEL: Readonly<Record<Elevation, string>> = {
  flat: 'Flat',
  hilly: 'Hilly',
  max: 'Max climbing',
  rolling: 'Rolling',
};

export const STOP_LABEL: Readonly<Record<Exclude<Stop, 'none'>, string>> = {
  cafe: 'Café',
  swim: 'Swim',
  viewpoint: 'Viewpoint',
  water: 'Drinking water',
};

export const STOP_NAME: Readonly<Record<Exclude<Stop, 'none'>, string>> = {
  cafe: 'Café stop',
  swim: 'Swim stop',
  viewpoint: 'Viewpoint',
  water: 'Drinking water',
};

export const ELEVATIONS: readonly Option<Elevation>[] = [
  { label: 'Flat', value: 'flat' },
  { label: 'Rolling', value: 'rolling' },
  { label: 'Hilly', value: 'hilly' },
  { label: 'Max', value: 'max' },
];

export const SURFACES: readonly Option<SurfacePreference>[] = [
  { label: 'Paved', value: 'paved' },
  { label: 'Mixed', value: 'mixed' },
  { label: 'Unpaved', value: 'unpaved' },
];

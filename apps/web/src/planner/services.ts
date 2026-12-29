import type { StopKind } from '@odo/contract';
import { Bike, Binoculars, Coffee, Droplet, House, ShoppingBasket, Toilet, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { Service } from './on-the-way.ts';

export type ServiceLook = { readonly icon: LucideIcon; readonly label: string; readonly color: string };

export const SERVICES: Readonly<Record<Service, ServiceLook>> = {
  cafe: { color: '#8a5a34', icon: Coffee, label: 'Cafés and bakeries' },
  food: { color: '#b0562b', icon: ShoppingBasket, label: 'Shops' },
  repair: { color: '#4b5563', icon: Bike, label: 'Bike shops and repair' },
  shelter: { color: '#6b6250', icon: House, label: 'Shelters' },
  swim: { color: '#1f7fae', icon: Waves, label: 'Swimming spots' },
  toilets: { color: '#5f5b6d', icon: Toilet, label: 'Toilets' },
  viewpoint: { color: '#3f7d3a', icon: Binoculars, label: 'Viewpoints' },
  water: { color: '#2b78b8', icon: Droplet, label: 'Drinking water' },
};

export const SERVICE_ORDER: readonly Service[] = [
  'cafe',
  'water',
  'food',
  'viewpoint',
  'swim',
  'repair',
  'shelter',
  'toilets',
];

export const STOP_ICON: Readonly<Record<StopKind, LucideIcon>> = {
  cafe: Coffee,
  swim: Waves,
  viewpoint: Binoculars,
  water: Droplet,
};

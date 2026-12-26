import type { RoadType, Steepness, Terrain } from '@odo/contract';
import { colors } from '@odo/map-style';
import type { CSSProperties } from 'react';

import { ROAD_LABEL, TERRAIN_LABEL } from '#web/lib/format.ts';

/** What a rider can have under their tyres or around them. */
export type Kind = RoadType | Terrain;

export const KIND_LABEL: Readonly<Record<Kind, string>> = { ...ROAD_LABEL, ...TERRAIN_LABEL };

export const KIND_COLOR: Readonly<Record<Kind, string>> = {
  asphalt: colors.terrainAsphalt,
  backroad: colors.roadBackroad,
  cobblestones: colors.terrainCobblestones,
  country_road: colors.roadCountry,
  cycleway: colors.roadCycleway,
  dirt: colors.terrainDirt,
  gravel: colors.terrainGravel,
  path: colors.roadPath,
  street: colors.roadStreet,
  unknown: colors.terrainUnknown,
};

const TEXTURE: Readonly<Partial<Record<Kind, CSSProperties>>> = {
  cobblestones: {
    backgroundImage:
      'linear-gradient(#ffffff55 1.5px, transparent 1.5px), linear-gradient(90deg, #ffffff55 1.5px, transparent 1.5px)',
    backgroundSize: '9px 7px',
  },
  dirt: {
    backgroundImage: 'radial-gradient(#ffffff33 1px, transparent 1.4px)',
    backgroundSize: '7px 7px',
  },
  gravel: {
    backgroundImage:
      'radial-gradient(#ffffff66 1.2px, transparent 1.6px), radial-gradient(#00000026 1px, transparent 1.4px)',
    backgroundPosition: '0 0, 4px 3px',
    backgroundSize: '8px 7px',
  },
};

export const lookOf = (kind: Kind): CSSProperties => ({
  backgroundColor: KIND_COLOR[kind],
  ...TEXTURE[kind],
});

export const STEEPNESS_COLOR: Readonly<Record<Steepness, string>> = {
  extreme: colors.climbExtreme,
  hard: colors.climbHard,
  light: colors.climbLight,
  medium: colors.climbMedium,
};

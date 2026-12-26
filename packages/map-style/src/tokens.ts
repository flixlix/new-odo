/** The odo design tokens. The iOS app gets the same values through `pnpm ios:sync`. */
export const colors = {
  background: '#F9FFFE',
  primary: '#088559',
  primaryTint: '#DDF1E9',
  surface: '#FFFFFF',
  text: '#1A1A1A',
  textMuted: '#6B7571',
  line: '#E3EAE7',
  danger: '#C93A32',

  climbLight: '#FFE3B3',
  climbMedium: '#FFB347',
  climbHard: '#FF7F50',
  climbExtreme: '#D64545',

  roadCycleway: '#34A853',
  roadBackroad: '#E6B83E',
  roadStreet: '#4B82B5',
  roadCountry: '#E54B3E',
  roadPath: '#8A7A5C',

  terrainAsphalt: '#2B2B2B',
  terrainGravel: '#A98B66',
  terrainCobblestones: '#8E9499',
  terrainDirt: '#6F4E37',
  terrainUnknown: '#D5DAD8',

  tailwind: '#34A853',
  headwind: '#E54B3E',

  warningSun: '#F28C28',
  warningConstruction: '#F2C230',
  warningNeutral: '#8E9499',
  warningWind: '#3B4A54',

  profileSwim: '#9DCAE8',
  profileFast: '#FE7E3D',
  profileChill: '#2B9671',
  profileElevation: '#5F5B6D',

  mapLand: '#D0E4B4',
  mapFarmland: '#DCEBC4',
  mapForest: '#B4D49A',
  mapTown: '#F4F0DC',
  mapWater: '#A6CFEE',
  mapWaterText: '#4F86AE',
  mapRoad: '#FFFFFF',
  mapRoadCasing: '#DDD9C4',
  mapCycleway: '#6FBF95',
  mapBuilding: '#E9E3CB',
  mapText: '#4B5449',
} as const;

export type ColorName = keyof typeof colors;

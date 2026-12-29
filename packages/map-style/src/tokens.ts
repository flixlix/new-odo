/** The odo design tokens. The iOS app gets the same values through `pnpm ios:sync`. */
export const colors = {
  background: '#F4F6F2',
  primary: '#088559',
  primaryTint: '#E1F2EA',
  /** Words on the tint, where the primary green would be too light to read. */
  primaryDeep: '#06704A',
  /** The way that comes after the next few hundred metres. */
  routeLater: '#8CCDB3',
  surface: '#FFFFFF',
  text: '#16201C',
  textMuted: '#5F6A65',
  line: '#E4E9E5',
  /** Under switches, sliders and marks that are off. */
  recess: '#E9EDE8',
  danger: '#C93A32',

  climbLight: '#FFDD9B',
  climbMedium: '#FB9E1E',
  climbHard: '#E2502B',
  climbExtreme: '#9E1B3C',

  roadCycleway: '#34A853',
  roadBackroad: '#E6B83E',
  roadStreet: '#4B82B5',
  roadCountry: '#E54B3E',
  roadPath: '#8A7A5C',

  terrainAsphalt: '#2B2B2B',
  terrainGravel: '#C79A5B',
  terrainCobblestones: '#8E9499',
  terrainDirt: '#6F4E37',
  terrainUnknown: '#D5DAD8',

  sceneryForest: '#4F9A4B',
  sceneryWater: '#3E9BD6',
  sceneryOpen: '#E3CB6B',
  sceneryTown: '#A9A3B3',

  tailwind: '#2B78B8',
  headwind: '#D9601A',
  windNeutral: '#C9D3CF',

  warningSun: '#F28C28',
  warningConstruction: '#F2C230',
  warningNeutral: '#8E9499',
  warningWind: '#3B4A54',

  profileSwim: '#9DCAE8',
  profileFast: '#FE7E3D',
  profileChill: '#2B9671',
  profileElevation: '#5F5B6D',

  mapLand: '#E2EED0',
  mapFarmland: '#EBF3DB',
  mapGrass: '#D6E8BD',
  mapForest: '#BEDAA5',
  mapTown: '#F6EFDD',
  mapWater: '#9CCBEC',
  mapWaterText: '#3B76A0',
  mapRoad: '#FFFFFF',
  mapRoadCasing: '#CFCDBB',
  /** Roads that bikes may not use. */
  mapMotorway: '#E6E1D0',
  mapMotorwayCasing: '#CDC7B0',
  mapCycleway: '#3FA57C',
  mapTrack: '#B79F74',
  mapBuilding: '#E8E2D1',
  mapText: '#36423B',
  mapTextMuted: '#66705F',
  mapShade: '#2F5E48',
} as const;

export type ColorName = keyof typeof colors;

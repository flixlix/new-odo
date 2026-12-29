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

  /**
   * The colours of a ride, on the map and in the graphs. Within each topic they differ in lightness as well as in hue,
   * so that colour-blind riders can tell them apart, and each stands out from the white route and from its dark edge.
   */
  climbLight: '#FAC638',
  climbMedium: '#F0801C',
  climbHard: '#D23A2B',
  climbExtreme: '#931F5A',

  roadCycleway: '#4DBD8B',
  roadBackroad: '#F7C02F',
  roadStreet: '#2A6BAE',
  roadCountry: '#DB4A4A',
  roadPath: '#7C4A2D',

  terrainAsphalt: '#5C7288',
  terrainGravel: '#D09A4A',
  terrainCobblestones: '#AB9BD0',
  terrainDirt: '#7E4322',
  terrainUnknown: '#C4CCC8',

  sceneryForest: '#4F9A4B',
  sceneryWater: '#3E9BD6',
  sceneryOpen: '#E3CB6B',
  sceneryTown: '#A9A3B3',

  tailwind: '#2B78B8',
  headwind: '#D9601A',
  windNeutral: '#BCC7C2',

  lightSun: '#F5B82E',
  lightShade: '#7F93DC',
  lightDark: '#4F4C7C',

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

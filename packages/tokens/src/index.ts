export type ColorToken = {
  hex: string;
  oklch: string;
};

export const kineticColors = {
  paper: {
    hex: "#f7f5f0",
    oklch: "oklch(97.03% 0.007 88.6)",
  },
  surface: {
    hex: "#fffdf8",
    oklch: "oklch(99.42% 0.007 88.6)",
  },
  ink: {
    hex: "#141413",
    oklch: "oklch(19.08% 0.002 106.6)",
  },
  signal: {
    hex: "#d8f000",
    oklch: "oklch(90.59% 0.2086 116.8)",
  },
  muted: {
    hex: "#5c5952",
    oklch: "oklch(46.46% 0.0117 87.5)",
  },
  line: {
    hex: "#d5d0c6",
    oklch: "oklch(85.88% 0.0147 84.6)",
  },
} as const satisfies Record<string, ColorToken>;

export const semanticColors = {
  background: kineticColors.paper,
  foreground: kineticColors.ink,
  card: kineticColors.surface,
  cardForeground: kineticColors.ink,
  primary: kineticColors.ink,
  primaryForeground: kineticColors.paper,
  secondary: kineticColors.surface,
  secondaryForeground: kineticColors.ink,
  muted: kineticColors.surface,
  mutedForeground: kineticColors.muted,
  accent: kineticColors.signal,
  accentForeground: kineticColors.ink,
  border: kineticColors.line,
  input: kineticColors.line,
  ring: kineticColors.ink,
  destructive: {
    hex: "#b42318",
    oklch: "oklch(50.5% 0.19 27)",
  },
  destructiveForeground: kineticColors.paper,
} as const satisfies Record<string, ColorToken>;

export const spacing = [4, 8, 12, 16, 24, 32] as const;

export const radius = {
  product: 4,
} as const;

export const fonts = {
  display: "Syne",
  ui: "Outfit",
  mono: "IBM Plex Mono",
} as const;

export const motion = {
  pathDrawOnMs: 1200,
  moodFill: "instant",
  screenEnterMs: 400,
} as const;

function toKebabCase(value: string): string {
  return value.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
}

export function toCssVariables(): string {
  const kineticLines = Object.entries(kineticColors).map(
    ([name, token]) => `  --odo-${name}: ${token.oklch};`,
  );
  const semanticLines = Object.entries(semanticColors).map(
    ([name, token]) => `  --${toKebabCase(name)}: ${token.oklch};`,
  );
  const spacingLines = spacing.map(
    (value, index) => `  --space-${index + 1}: ${value}px;`,
  );

  return [
    ":root {",
    ...kineticLines,
    ...semanticLines,
    ...spacingLines,
    `  --radius: ${radius.product}px;`,
    `  --font-family-display: "${fonts.display}", sans-serif;`,
    `  --font-family-ui: "${fonts.ui}", sans-serif;`,
    `  --font-family-mono: "${fonts.mono}", ui-monospace, monospace;`,
    `  --motion-path-draw-on: ${motion.pathDrawOnMs}ms;`,
    `  --motion-screen-enter: ${motion.screenEnterMs}ms;`,
    "}",
    "",
  ].join("\n");
}

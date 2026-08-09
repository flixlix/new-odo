import { describe, expect, it } from "vitest";
import {
  fonts,
  kineticColors,
  motion,
  radius,
  semanticColors,
  spacing,
  toCssVariables,
} from "./index.js";

describe("@odo-bike/tokens Kinetic foundations", () => {
  it("seeds Kinetic daylight color names and hex values from foundations", () => {
    expect(kineticColors.paper.hex).toBe("#f7f5f0");
    expect(kineticColors.surface.hex).toBe("#fffdf8");
    expect(kineticColors.ink.hex).toBe("#141413");
    expect(kineticColors.signal.hex).toBe("#d8f000");
    expect(kineticColors.muted.hex).toBe("#5c5952");
    expect(kineticColors.line.hex).toBe("#d5d0c6");
  });

  it("maps ink to primary and signal to accent selection", () => {
    expect(semanticColors.primary.hex).toBe(kineticColors.ink.hex);
    expect(semanticColors.primaryForeground.hex).toBe(kineticColors.paper.hex);
    expect(semanticColors.accent.hex).toBe(kineticColors.signal.hex);
    expect(semanticColors.accentForeground.hex).toBe(kineticColors.ink.hex);
    expect(semanticColors.background.hex).toBe(kineticColors.paper.hex);
    expect(semanticColors.card.hex).toBe(kineticColors.surface.hex);
    expect(semanticColors.mutedForeground.hex).toBe(kineticColors.muted.hex);
    expect(semanticColors.border.hex).toBe(kineticColors.line.hex);
  });


  it("seeds spacing scale, product radius, type families, and motion", () => {
    expect(spacing).toEqual([4, 8, 12, 16, 24, 32]);
    expect(radius.product).toBe(4);
    expect(fonts.display).toBe("Syne");
    expect(fonts.ui).toBe("Outfit");
    expect(fonts.mono).toBe("IBM Plex Mono");
    expect(motion.pathDrawOnMs).toBe(1200);
    expect(motion.screenEnterMs).toBe(400);
  });

  it("exposes oklch source strings for each Kinetic color", () => {
    for (const token of Object.values(kineticColors)) {
      expect(token.oklch).toMatch(/^oklch\(/);
    }
  });

  it("emits CSS custom properties for Kinetic and semantic colors", () => {
    const css = toCssVariables();
    expect(css).toContain("--odo-paper:");
    expect(css).toContain("--odo-ink:");
    expect(css).toContain("--odo-signal:");
    expect(css).toContain("--primary:");
    expect(css).toContain("--primary-foreground:");
    expect(css).toContain("--accent:");
    expect(css).toContain("--muted-foreground:");
    expect(css).toContain("--radius: 4px");
  });
});

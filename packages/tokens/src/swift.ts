import { kineticColors } from "./index.js";

export function toSwiftColorExtension(): string {
  const cases = Object.entries(kineticColors)
    .map(([name, token]) => {
      const hex = token.hex.slice(1);
      const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      return `        static let ${name} = Color(red: ${r.toFixed(6)}, green: ${g.toFixed(6)}, blue: ${b.toFixed(6)})`;
    })
    .join("\n");

  return [
    "import SwiftUI",
    "",
    "extension Color {",
    "    enum Odo {",
    cases,
    "    }",
    "}",
    "",
  ].join("\n");
}

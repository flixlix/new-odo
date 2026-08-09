import type { Start } from "@odo-bike/domain";
import type { GeoJsonLineString } from "./geometry.js";

export type GpxRouteInput = {
  name: string;
  start: Start;
  geometry: GeoJsonLineString;
  elevation?: number[];
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function toGpx(input: GpxRouteInput): string {
  const points = input.geometry.coordinates.map(([lon, lat], index) => {
    const elevation = input.elevation?.[index];
    const ele =
      elevation === undefined
        ? ""
        : `\n        <ele>${elevation.toFixed(1)}</ele>`;
    return `      <trkpt lat="${lat}" lon="${lon}">${ele}
      </trkpt>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="odo" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(input.name)}</name>
    <desc>Start ${input.start.latitude}, ${input.start.longitude}</desc>
  </metadata>
  <trk>
    <name>${escapeXml(input.name)}</name>
    <trkseg>
${points.join("\n")}
    </trkseg>
  </trk>
</gpx>
`;
}

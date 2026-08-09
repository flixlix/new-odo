import { describe, expect, it } from "vitest";
import { toGpx } from "./gpx.js";

describe("toGpx", () => {
  it("serializes a LineString Route into GPX with elevation", () => {
    const gpx = toGpx({
      name: "Carnaxide loop",
      start: { latitude: 38.72, longitude: -9.24 },
      geometry: {
        type: "LineString",
        coordinates: [
          [-9.24, 38.72],
          [-9.23, 38.73],
        ],
      },
      elevation: [40, 55],
    });

    expect(gpx).toContain("<name>Carnaxide loop</name>");
    expect(gpx).toContain("<desc>Start 38.72, -9.24</desc>");
    expect(gpx).toContain('<trkpt lat="38.72" lon="-9.24">');
    expect(gpx).toContain("<ele>40.0</ele>");
    expect(gpx).toContain('<trkpt lat="38.73" lon="-9.23">');
    expect(gpx).toContain("<ele>55.0</ele>");
    expect(gpx).toContain('creator="odo"');
  });

  it("escapes Route names in GPX metadata", () => {
    const gpx = toGpx({
      name: `Quiet & <Hills> "loop"`,
      start: { latitude: 38.72, longitude: -9.24 },
      geometry: {
        type: "LineString",
        coordinates: [[-9.24, 38.72]],
      },
    });

    expect(gpx).toContain("Quiet &amp; &lt;Hills&gt; &quot;loop&quot;");
    expect(gpx).not.toContain("<ele>");
  });
});

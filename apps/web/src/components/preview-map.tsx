import { useEffect, useRef } from "react";
import {
  GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJsonLineString } from "@odo-bike/api";
import type { Start } from "@odo-bike/domain";
import { getWebConfig } from "../lib/config";

export type PreviewMapProps = {
  geometry: GeoJsonLineString | null;
  start: Start | null;
  className?: string;
};

const PATH_SOURCE = "preview-path";
const PATH_LAYER = "preview-path-line";

function paintPath(map: MapLibreMap, geometry: GeoJsonLineString) {
  const source = map.getSource(PATH_SOURCE) as GeoJSONSource | undefined;
  if (!source) {
    return false;
  }
  source.setData({
    type: "Feature",
    properties: {},
    geometry,
  });
  const first = geometry.coordinates[0] as [number, number];
  const bounds = new LngLatBounds(first, first);
  for (const coord of geometry.coordinates) {
    bounds.extend(coord as [number, number]);
  }
  map.fitBounds(bounds, { padding: 48, duration: 400 });

  const started = performance.now();
  const tick = (now: number) => {
    if (!map.getLayer(PATH_LAYER)) {
      return;
    }
    const progress = Math.min(1, (now - started) / 1200);
    map.setPaintProperty(PATH_LAYER, "line-gradient", [
      "interpolate",
      ["linear"],
      ["line-progress"],
      0,
      "#141413",
      progress,
      "#141413",
      Math.min(1, progress + 0.001),
      "rgba(20, 20, 19, 0)",
      1,
      "rgba(20, 20, 19, 0)",
    ]);
    if (progress < 1) {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
  return true;
}

export function PreviewMap({ geometry, start, className }: PreviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const sourceReady = useRef(false);
  const pendingGeometry = useRef<GeoJsonLineString | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }
    const map = new MapLibreMap({
      container: containerRef.current,
      style: getWebConfig().mapStyleUrl,
      center: [-9.24, 38.72],
      zoom: 1.6,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource(PATH_SOURCE, {
        type: "geojson",
        lineMetrics: true,
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: [] },
        },
      });
      map.addLayer({
        id: PATH_LAYER,
        type: "line",
        source: PATH_SOURCE,
        paint: {
          "line-width": 4,
          "line-gradient": [
            "interpolate",
            ["linear"],
            ["line-progress"],
            0,
            "#141413",
            1,
            "#141413",
          ],
        },
      });
      sourceReady.current = true;
      if (pendingGeometry.current) {
        paintPath(map, pendingGeometry.current);
      }
    });
    return () => {
      map.remove();
      mapRef.current = null;
      sourceReady.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !start || geometry) {
      return;
    }
    map.flyTo({
      center: [start.longitude, start.latitude],
      zoom: 10,
      duration: 400,
    });
  }, [start, geometry]);

  useEffect(() => {
    pendingGeometry.current = geometry;
    const map = mapRef.current;
    if (!map || !geometry || geometry.coordinates.length === 0) {
      return;
    }
    if (sourceReady.current) {
      paintPath(map, geometry);
    }
  }, [geometry]);

  return (
    <div
      ref={containerRef}
      className={
        className ??
        "h-[420px] w-full overflow-hidden rounded-md border border-border"
      }
      aria-label="Preview map"
    />
  );
}

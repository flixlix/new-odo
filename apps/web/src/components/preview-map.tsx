import { useEffect, useRef } from "react";
import {
  GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJsonLineString } from "@odo-bike/api";
import { getWebConfig } from "../lib/config";

export type PreviewMapProps = {
  geometry: GeoJsonLineString | null;
  start: { latitude: number; longitude: number } | null;
};

export function PreviewMap({ geometry, start }: PreviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const sourceReady = useRef(false);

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
      map.addSource("preview-route", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: [] },
        },
      });
      map.addLayer({
        id: "preview-route-line",
        type: "line",
        source: "preview-route",
        paint: {
          "line-color": "#141413",
          "line-width": 4,
          "line-opacity": 1,
        },
      });
      sourceReady.current = true;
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
    const map = mapRef.current;
    if (!map || !geometry || geometry.coordinates.length === 0) {
      return;
    }
    const apply = () => {
      const source = map.getSource("preview-route") as GeoJSONSource | undefined;
      if (!source) {
        return;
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
    };
    if (sourceReady.current || map.isStyleLoaded()) {
      apply();
    } else {
      map.once("load", apply);
    }
  }, [geometry]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full overflow-hidden rounded-md border border-border"
      aria-label="Preview map"
    />
  );
}

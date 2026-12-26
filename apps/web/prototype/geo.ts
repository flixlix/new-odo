import type { Sample } from './rides.ts';

export type Feature = {
  geometry: { type: string; coordinates: never };
  properties: { layer: string; class?: string; name?: string };
};
export type Land = { features: Feature[] };
export type Relief = {
  west: number; south: number; east: number; north: number;
  cols: number; rows: number; heights: number[];
};
export type Palette = {
  land: string; forest: string; town: string; water: string;
  road: string; minor: string; text: string; halo: string;
};
export type Project = (lon: number, lat: number) => [number, number];

const K = Math.cos((47.86 * Math.PI) / 180);
export const flat = (lon: number, lat: number): [number, number] => [lon * K, -lat];

type Pt = [number, number];
const rings = (feature: Feature): Pt[][] => {
  const c = feature.geometry.coordinates as unknown;
  switch (feature.geometry.type) {
    case 'LineString': return [c as Pt[]];
    case 'MultiLineString': case 'Polygon': return c as Pt[][];
    case 'MultiPolygon': return (c as Pt[][][]).flat();
    default: return [];
  }
};

const WIDE: Record<string, number> = { motorway: 3, trunk: 2.6, primary: 2.2, secondary: 1.7, tertiary: 1.3 };

export const drawLand = (
  ctx: CanvasRenderingContext2D, land: Land, project: Project, palette: Palette, zoom: number,
): void => {
  const path = (feature: Feature, close: boolean): void => {
    for (const ring of rings(feature)) {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      if (close) ctx.closePath();
    }
  };
  ctx.fillStyle = palette.land;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const [layer, color] of [['landcover', palette.forest], ['landuse', palette.town], ['water', palette.water]] as const) {
    ctx.fillStyle = color;
    for (const feature of land.features) {
      if (feature.properties.layer !== layer) continue;
      ctx.beginPath(); path(feature, true); ctx.fill('evenodd');
    }
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const major of [false, true]) {
    ctx.strokeStyle = major ? palette.road : palette.minor;
    for (const feature of land.features) {
      if (feature.properties.layer !== 'transportation') continue;
      const wide = WIDE[feature.properties.class ?? ''];
      if ((wide !== undefined) !== major) continue;
      ctx.lineWidth = (wide ?? 0.7) * zoom;
      ctx.beginPath(); path(feature, false); ctx.stroke();
    }
  }
};

export const places = (land: Land): { name: string; lon: number; lat: number; size: number }[] =>
  land.features.flatMap((f) => {
    if (f.geometry.type !== 'Point' || f.properties.name === undefined) return [];
    const [lon, lat] = f.geometry.coordinates as unknown as Pt;
    return [{ lat, lon, name: f.properties.name, size: { city: 0, town: 1 }[f.properties.class ?? ''] ?? 2 }];
  }).toSorted((a, b) => a.size - b.size);

export type Box = { x0: number; y0: number; x1: number; y1: number };
export const boxOf = (samples: Sample[]): Box => {
  const xs = samples.map((s) => flat(s.lon, s.lat));
  return {
    x0: Math.min(...xs.map((p) => p[0])), x1: Math.max(...xs.map((p) => p[0])),
    y0: Math.min(...xs.map((p) => p[1])), y1: Math.max(...xs.map((p) => p[1])),
  };
};

export type Pad = { top: number; right: number; bottom: number; left: number };
export const fit = (box: Box, w: number, h: number, pad: Pad): { project: Project; scale: number } => {
  const scale = Math.min((w - pad.left - pad.right) / (box.x1 - box.x0), (h - pad.top - pad.bottom) / (box.y1 - box.y0));
  const ox = pad.left + (w - pad.left - pad.right - (box.x1 - box.x0) * scale) / 2;
  const oy = pad.top + (h - pad.top - pad.bottom - (box.y1 - box.y0) * scale) / 2;
  return {
    project: (lon, lat) => { const [x, y] = flat(lon, lat); return [ox + (x - box.x0) * scale, oy + (y - box.y0) * scale]; },
    scale,
  };
};

export const metresBetween = (a: { lon: number; lat: number }, b: { lon: number; lat: number }): number =>
  Math.hypot((a.lon - b.lon) * K, a.lat - b.lat) * 111_320;

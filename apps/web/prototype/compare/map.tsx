import type { LatLon, TrackPoint } from '@odo/contract';
import { colors } from '@odo/map-style';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { JSX, PointerEvent } from 'react';

import { flat, places } from '../geo.ts';
import type { Feature } from '../geo.ts';
import { land } from '../land-data.ts';

export type MapLine = { track: readonly TrackPoint[]; color: string; ghost?: boolean; width?: number; flat?: boolean };
export type MapMarker = LatLon & { key: string; kind: 'home' | 'start' | 'stop' | 'rider' | 'cursor' | 'climb'; label?: string };
type Pt = [number, number];
type View = { x: number; y: number; k: number };

const MARK: Record<MapMarker['kind'], string> = {
  climb: 'numbers grid size-[18px] place-items-center rounded-full bg-ink text-[11px] leading-none text-white',
  cursor: 'size-5 rounded-full border-[3px] border-white bg-ink shadow-float',
  home: 'size-6 rounded-full border-4 border-white bg-ink shadow-float',
  rider: 'size-6 rounded-full border-4 border-white bg-[#2f7cf6] shadow-float',
  start: 'size-4 rounded-full border-[3px] border-white bg-ink shadow-float',
  stop: 'size-5 rounded-full border-4 border-white bg-primary shadow-float',
};
const WIDE: Record<string, number> = { motorway: 3.4, trunk: 3.2, primary: 2.8, secondary: 2.4, tertiary: 2 };

const add = (path: Path2D, feature: Feature): void => {
  const c = feature.geometry.coordinates as unknown;
  const type = feature.geometry.type;
  const rings = (type === 'LineString' ? [c] : type === 'MultiPolygon' ? (c as Pt[][][]).flat() : c) as Pt[][];
  for (const ring of rings) {
    ring.forEach(([lon, lat], i) => { const [x, y] = flat(lon, lat); if (i === 0) path.moveTo(x, y); else path.lineTo(x, y); });
    if (type.endsWith('Polygon')) path.closePath();
  }
};
const group = (test: (f: Feature) => boolean): Path2D => {
  const path = new Path2D();
  for (const f of land.features) if (f.geometry.type !== 'Point' && test(f)) add(path, f);
  return path;
};
const fills = [
  [group((f) => f.properties.layer === 'landcover'), colors.mapForest],
  [group((f) => f.properties.layer === 'landuse'), colors.mapTown],
  [group((f) => f.properties.layer === 'water'), colors.mapWater],
] as const;
const minor = group((f) => f.properties.layer === 'transportation' && !(f.properties.class! in WIDE));
const roads = Object.entries(WIDE).map(([kind, wide]) => [group((f) => f.properties.layer === 'transportation' && f.properties.class === kind), wide] as const);
const names = places(land);
const NONE = { bottom: 32, left: 32, right: 32, top: 32 };
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** PROTOTYPE: the recorded map, drawn on a canvas, with the same props as the app's own. */
export const RouteMap = ({ label, lines, markers, frame, center, padding = NONE, className = '', cursor = null, chase = false, track: way, onPoint, faded = false }: {
  label: string; lines: readonly MapLine[]; markers: readonly MapMarker[]; frame: readonly TrackPoint[] | null;
  center: LatLon; padding?: typeof NONE; className?: string;
  cursor?: LatLon | null; chase?: boolean; track?: readonly TrackPoint[]; onPoint?: (at: number | null) => void; faded?: boolean;
}): JSX.Element => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [[w, h], setSize] = useState<Pt>([0, 0]);
  const [view, setView] = useState<View | null>(null);
  const now = useRef<View | null>(null);
  const go = (next: View): void => { now.current = next; setView(next); };
  useLayoutEffect(() => {
    const read = (): void => { if (box.current) setSize([box.current.clientWidth, box.current.clientHeight]); };
    read();
    const watch = new ResizeObserver(read);
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const { top, bottom, left, right } = padding;
  useEffect(() => {
    if (w === 0 || h === 0) return;
    const fit = (part: readonly TrackPoint[] | null | undefined): View => {
    const points = (part && part.length > 1 ? part : [[center.lon - 0.05, center.lat - 0.04], [center.lon + 0.05, center.lat + 0.04]]).map((p) => flat(p[0]!, p[1]!));
    const xs = points.map((p) => p[0]); const ys = points.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(60_000, (w - left - right) / Math.max(1e-6, x1 - x0), (h - top - bottom) / Math.max(1e-6, y1 - y0));
    return { k, x: (x0 + x1) / 2 - (left - right) / 2 / k, y: (y0 + y1) / 2 - (top - bottom) / 2 / k };
    };
    if (chase && cursor && now.current) {
      const whole = fit(way); const [x, y] = flat(cursor.lon, cursor.lat); const v = now.current;
      go({ k: v.k + (whole.k * 2.2 - v.k) * 0.08, x: v.x + (x - v.x) * 0.08, y: v.y + (y - v.y) * 0.08 });
      return;
    }
    const goal = fit(frame);
    const from = now.current;
    if (from === null || calm()) { go(goal); return; }
    const begin = performance.now();
    let id = 0;
    const step = (time: number): void => {
      const t = Math.min(1, Math.max(0, (time - begin) / 700));
      const e = 1 - (1 - t) ** 3;
      go({ k: from.k * (goal.k / from.k) ** e, x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e });
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [chase, chase ? cursor : null, frame, w, h, top, bottom, left, right, center.lat, center.lon]);

  useEffect(() => {
    const element = canvas.current; const ctx = element?.getContext('2d');
    if (!element || !ctx || view === null) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (element.width !== w * ratio || element.height !== h * ratio) { element.width = w * ratio; element.height = h * ratio; }
    const k = view.k * ratio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colors.mapLand; ctx.fillRect(0, 0, element.width, element.height);
    ctx.setTransform(k, 0, 0, k, (w / 2) * ratio - view.x * k, (h / 2) * ratio - view.y * k);
    for (const [path, color] of fills) { ctx.fillStyle = color; ctx.fill(path, 'evenodd'); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = colors.mapRoad;
    const zoom = Math.min(2.4, Math.max(0.7, view.k / 5000));
    ctx.lineWidth = (0.9 * zoom * ratio) / k; ctx.stroke(minor);
    for (const [path, wide] of roads) { ctx.lineWidth = (wide * zoom * ratio) / k; ctx.stroke(path); }
    const track = (line: MapLine, color: string, wide: number): void => {
      ctx.strokeStyle = color; ctx.lineWidth = (wide * ratio) / k; ctx.beginPath();
      line.track.forEach((p, i) => { const [x, y] = flat(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    };
    if (faded) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.38; ctx.fillStyle = colors.background; ctx.fillRect(0, 0, element.width, element.height); ctx.restore(); }
    if (lines.some((l) => l.width)) {
      for (const l of lines) if (!l.flat) track(l, l.color, l.width!);
      ctx.lineCap = 'butt';
      for (const l of lines) if (l.flat) track(l, l.color, l.width!);
      ctx.lineCap = 'round';
      return;
    }
    for (const l of lines) if (l.ghost) track(l, 'rgba(255,255,255,.9)', 5);
    for (const l of lines) if (!l.ghost) track(l, '#fff', 8.5);
    for (const l of lines) if (!l.ghost) track(l, l.color, 5);
  }, [view, lines, faded, w, h]);

  const pointers = useRef(new Map<number, Pt>());
  const zoomAt = (px: number, py: number, by: number): void => {
    const v = now.current; if (!v) return;
    const k = Math.min(200_000, Math.max(1500, v.k * by));
    const [ox, oy] = [px - w / 2, py - h / 2];
    go({ k, x: v.x + ox / v.k - ox / k, y: v.y + oy / v.k - oy / k });
  };
  const move = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && !event.buttons && way && onPoint && now.current) {
      const r = box.current!.getBoundingClientRect(); let best = 16; let at: number | null = null;
      for (const p of way) { const [x, y] = place(p[0], p[1]); const d = Math.hypot(x + r.left - event.clientX, y + r.top - event.clientY); if (d < best) { best = d; at = p[3]; } }
      onPoint(at);
    }
    const last = pointers.current.get(event.pointerId); const v = now.current;
    if (!last || !v) return;
    const next: Pt = [event.clientX, event.clientY];
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, next);
    if (other) {
      const r = box.current!.getBoundingClientRect();
      zoomAt((next[0] + other[0]) / 2 - r.left, (next[1] + other[1]) / 2 - r.top,
        Math.hypot(next[0] - other[0], next[1] - other[1]) / Math.max(1, Math.hypot(last[0] - other[0], last[1] - other[1])));
    } else go({ ...v, x: v.x - (next[0] - last[0]) / v.k, y: v.y - (next[1] - last[1]) / v.k });
  };
  const drop = (event: PointerEvent): void => { pointers.current.delete(event.pointerId); };
  useEffect(() => {
    const element = box.current; if (!element) return;
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const r = element.getBoundingClientRect();
      zoomAt(event.clientX - r.left, event.clientY - r.top, Math.exp(-event.deltaY / 300));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [w, h]);
  const place = (lon: number, lat: number): Pt => {
    const [x, y] = flat(lon, lat);
    return view ? [(x - view.x) * view.k + w / 2, (y - view.y) * view.k + h / 2] : [0, 0];
  };
  const taken: Pt[] = [];
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: colors.mapLand }}>
      <div ref={box} role="img" aria-label={label} className="absolute inset-0 cursor-grab touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, [e.clientX, e.clientY]); }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        <canvas ref={canvas} className="size-full" />
        {view === null ? null : names.map(({ name, lon, lat }) => {
          const [x, y] = place(lon, lat);
          if (x < 30 || x > w - 30 || y < 12 || y > h - 12 || taken.some(([a, b]) => Math.abs(a - x) < 90 && Math.abs(b - y) < 24)) return null;
          taken.push([x, y]);
          return <span key={name} className="pointer-events-none absolute top-0 left-0 text-[12px] whitespace-nowrap" style={{ color: colors.mapText, textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff', transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}>{name}</span>;
        })}
        {view === null ? null : [...markers, ...(cursor ? [{ ...cursor, key: 'cursor', kind: 'cursor' as const, label: undefined }] : [])].map((m) => {
          const [x, y] = place(m.lon, m.lat);
          return <span key={m.key} title={m.label} className={`pointer-events-none absolute top-0 left-0 ${MARK[m.kind]}`} style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)${m.kind === 'climb' ? ' translate(15px, -13px)' : ''}`, zIndex: m.kind === 'cursor' ? 2 : 1 }}>{m.kind === 'climb' ? m.label : null}</span>;
        })}
      </div>
      <span className="pointer-events-none absolute right-3 bottom-1.5 text-[10px]" style={{ color: colors.mapText }}>© OpenStreetMap, OpenFreeMap</span>
    </div>
  );
};

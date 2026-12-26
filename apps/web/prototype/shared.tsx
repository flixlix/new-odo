import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode, RefObject } from 'react';

import { boxOf, drawLand, fit, places } from './geo.ts';
import type { Pad, Palette } from './geo.ts';
import { land, relief } from './land-data.ts';
import { clock, km, nearest, steep, temperatureAt } from './rides.ts';
import type { Ride, Sample, Surface, Traffic } from './rides.ts';

/** The usual is grey, the exception has a colour. */
export const INK = {
  steep: ['#c3ccc7', '#f0a93b', '#dd5f22', '#9c1c2e'],
  surface: { ferry: '#6aa5cf', gravel: '#c98a1b', paved: '#b4bfba', rough: '#8a3d1f' } satisfies Record<Surface, string>,
  traffic: { cars: '#d2432f', free: '#1c9a78', quiet: '#b4bfba' } satisfies Record<Traffic, string>,
  wind: { head: '#d2432f', none: '#b4bfba', tail: '#0e87a8' },
};

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const useSize = <T extends HTMLElement>(): [RefObject<T | null>, number, number] => {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const measure = (): void => { if (ref.current) setSize([ref.current.clientWidth, ref.current.clientHeight]); };
    measure();
    const observer = new ResizeObserver(measure);
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size[0], size[1]];
};

export const useWide = (): boolean => {
  const [wide, setWide] = useState(() => innerWidth >= 900);
  useEffect(() => {
    const on = (): void => setWide(innerWidth >= 900);
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return wide;
};

/** Moves a number to its target over a quarter of a second. */
export const useTween = (target: [number, number]): [number, number] => {
  const [value, setValue] = useState(target);
  const now = useRef(target);
  useEffect(() => {
    const from = now.current;
    const begin = performance.now();
    const length = calm() ? 1 : 280;
    let frame = 0;
    const tick = (time: number): void => {
      const t = Math.min(1, Math.max(0, (time - begin) / length));
      const e = 1 - (1 - t) ** 3;
      now.current = [from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e];
      setValue(now.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target[0], target[1]]);
  return value;
};

export type MapLine = { ride: Ride; color: string; width: number; casing?: string; colorOf?: (s: Sample) => string };

export const LandMap = ({ frame, lines, palette, pad, dot = null, range = null, names = 6, style, onPick }: {
  frame: Sample[]; lines: MapLine[]; palette: Palette; pad: Pad; dot?: Sample | null;
  range?: [number, number] | null; names?: number; style?: CSSProperties; onPick?: (ride: Ride) => void;
}): ReactNode => {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const ready = w > 0 && h > 0;
  const { project, scale } = fit(boxOf(frame), Math.max(w, 1), Math.max(h, 1), pad);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx || !ready) return;
    const ratio = Math.min(2, devicePixelRatio);
    element.width = w * ratio;
    element.height = h * ratio;
    const placed = fit(boxOf(frame), w, h, pad).project;
    drawLand(ctx, land, (lon, lat) => { const [x, y] = placed(lon, lat); return [x * ratio, y * ratio]; }, palette,
      ratio * Math.min(1.5, Math.max(0.6, scale / 3200)));
    // The recording ends somewhere. Let it fade instead of showing a cut edge.
    const [l, t] = placed(relief.west, relief.north);
    const [r, b] = placed(relief.east, relief.south);
    const fade = 46 * ratio;
    for (const [x0, y0, x1, y1] of [[l, 0, 1, 0], [r, 0, -1, 0], [0, t, 0, 1], [0, b, 0, -1]] as const) {
      const gradient = ctx.createLinearGradient(x0 * ratio, y0 * ratio, x0 * ratio + x1 * fade, y0 * ratio + y1 * fade);
      gradient.addColorStop(0, palette.land);
      gradient.addColorStop(1, `${palette.land}00`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x1 === 0 ? 0 : x1 > 0 ? 0 : x0 * ratio - fade, y1 === 0 ? 0 : y1 > 0 ? 0 : y0 * ratio - fade,
        x1 === 0 ? element.width : x1 > 0 ? x0 * ratio + fade : element.width, y1 === 0 ? element.height : y1 > 0 ? y0 * ratio + fade : element.height);
    }
  }, [w, h, frame, palette, scale]);

  const d = (samples: Sample[]): string => samples.map((s) => project(s.lon, s.lat).map((n) => n.toFixed(1)).join(',')).join(' ');
  const shown: { name: string; x: number; y: number }[] = [];
  for (const place of places(land)) {
    const [x, y] = project(place.lon, place.lat);
    const inside = x > 40 && x < w - 40 && y > pad.top * 0.6 && y < h - pad.bottom * 0.6;
    if (inside && shown.length < names && shown.every((o) => Math.abs(o.x - x) > 84 || Math.abs(o.y - y) > 22)) {
      shown.push({ name: place.name, x, y });
    }
  }
  const home = frame[0]!;
  return (
    <div ref={ref} className="land" style={style}>
      <canvas ref={canvas} aria-hidden />
      {ready ? (
        <svg width={w} height={h} role="img" aria-label="Map with the ride">
          {shown.map((p) => (
            <text key={p.name} x={p.x} y={p.y} fill={palette.text} stroke={palette.halo} strokeWidth={3} paintOrder="stroke" textAnchor="middle" fontSize={12.5}>{p.name}</text>
          ))}
          {lines.map(({ ride, color, width, casing, colorOf }) => (
            <g key={ride.key} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={range && dot === undefined ? 0.4 : 1}
              onClick={onPick ? () => onPick(ride) : undefined} style={{ cursor: onPick ? 'pointer' : undefined }}>
              {onPick ? <polyline points={d(ride.samples)} stroke="transparent" strokeWidth={22} /> : null}
              {casing ? <polyline points={d(ride.samples)} stroke={casing} strokeWidth={width + 4} /> : null}
              {colorOf
                ? segments(ride.samples, colorOf).map((s) => <polyline key={s.points[0]!.at} points={d(s.points)} stroke={s.color} strokeWidth={width} />)
                : <polyline points={d(ride.samples)} stroke={color} strokeWidth={width} opacity={range ? 0.35 : 1} />}
              {range ? <polyline points={d(ride.samples.filter((s) => s.at >= range[0] && s.at <= range[1]))} stroke={color} strokeWidth={width + 1} /> : null}
            </g>
          ))}
          <circle cx={project(home.lon, home.lat)[0]} cy={project(home.lon, home.lat)[1]} r={5} fill="#fff" stroke="#14211c" strokeWidth={3} />
          {dot ? <circle cx={project(dot.lon, dot.lat)[0]} cy={project(dot.lon, dot.lat)[1]} r={8} fill="#14211c" stroke="#fff" strokeWidth={3} /> : null}
        </svg>
      ) : null}
      <span className="credit" style={{ color: palette.text }}>© OpenStreetMap, OpenFreeMap</span>
    </div>
  );
};

export const segments = (samples: Sample[], colorOf: (s: Sample) => string): { color: string; points: Sample[] }[] => {
  const out: { color: string; points: Sample[] }[] = [];
  samples.forEach((s, i) => {
    const color = colorOf(s);
    const last = out.at(-1);
    if (last?.color === color) last.points.push(s);
    else out.push({ color, points: i > 0 ? [samples[i - 1]!, s] : [s] });
  });
  return out;
};

/** One finger along the ride. Arrow keys work too. */
export const Scrub = ({ ride, at, from = 0, to, onChange, style, children }: {
  ride: Ride; at: number; from?: number; to?: number; onChange: (at: number) => void; style?: CSSProperties; children?: ReactNode;
}): ReactNode => {
  const end = to ?? ride.samples.at(-1)!.at;
  const move = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.pointerType !== 'mouse' && event.type === 'pointermove' && event.buttons === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    onChange(from + Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * (end - from));
  };
  const here = nearest(ride, at);
  return (
    <div className="scrub" style={style} role="slider" tabIndex={0} aria-label="Position along the ride"
      aria-valuemin={0} aria-valuemax={Math.round(end)} aria-valuenow={Math.round(at)}
      aria-valuetext={`${km(at)} km, ${clock(ride, here.minute)}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        onChange(Math.max(from, Math.min(end, at + step * (end - from) * 0.01)));
      }}>
      {children}
    </div>
  );
};

export const windColor = (wind: number): string => (wind > 2 ? INK.wind.tail : wind < -2 ? INK.wind.head : INK.wind.none);
export const steepColor = (s: Sample): string => INK.steep[steep(s.grade)]!;
export const degrees = (ride: Ride, minute: number): string => {
  const t = temperatureAt(ride, minute);
  return t === null ? '' : `${t}°`;
};
export const Back = ({ onClick }: { onClick: () => void }): ReactNode => (
  <button type="button" className="round" aria-label="Back to all rides" onClick={onClick}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 5-7 7 7 7" /></svg>
  </button>
);
export const dayOf = (ride: Ride): string => ride.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin', weekday: 'long' });

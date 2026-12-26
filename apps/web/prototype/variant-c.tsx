import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { STEEP_LABEL, SURFACE_LABEL, TRAFFIC_LABEL, clock, km, nearest, rides, span, steep, windWord } from './rides.ts';
import type { Ride, Sample } from './rides.ts';
import { createScene } from './scene.ts';
import type { Label, Scene } from './scene.ts';
import { Scrub, calm, degrees, useSize, useWide } from './shared.tsx';

/** C: the map is the graph. The data stands on the road where it happens, and there is no separate details page. */

type Layer = { key: string; name: string; note: string; classes: { key: string; label: string; color: string }[]; of: (s: Sample) => string; height: (s: Sample) => number };
const LAYERS: Layer[] = [
  { classes: [1, 2, 3].map((n) => ({ color: ['', '#f0b24a', '#ee7135', '#d9354a'][n]!, key: String(n), label: STEEP_LABEL[n as 1 | 2 | 3] })), height: (s) => Math.max(0.1, s.grade * 0.13), key: 'climbs', name: 'Climbs', note: 'Higher wall, steeper road', of: (s) => String(steep(s.grade)) },
  { classes: [{ color: '#8fa5b3', key: 'paved', label: SURFACE_LABEL.paved }, { color: '#e0a03a', key: 'gravel', label: SURFACE_LABEL.gravel }, { color: '#c8552b', key: 'rough', label: SURFACE_LABEL.rough }, { color: '#6ab4e0', key: 'ferry', label: SURFACE_LABEL.ferry }], height: () => 0.5, key: 'surface', name: 'Surface', note: 'What is under your tyres', of: (s) => s.surface },
  { classes: [{ color: '#23a883', key: 'free', label: TRAFFIC_LABEL.free }, { color: '#9488d8', key: 'quiet', label: TRAFFIC_LABEL.quiet }, { color: '#e0523c', key: 'cars', label: TRAFFIC_LABEL.cars }], height: () => 0.5, key: 'traffic', name: 'Traffic', note: 'Who you share the road with', of: (s) => s.traffic },
  { classes: [{ color: '#35a6c9', key: 'tail', label: 'Pushes you' }, { color: '#e0523c', key: 'head', label: 'Holds you back' }], height: (s) => Math.abs(s.wind) * 0.075, key: 'wind', name: 'Wind', note: 'Higher wall, stronger wind', of: (s) => (s.wind > 2 ? 'tail' : s.wind < -2 ? 'head' : 'none') },
];

const Strip = ({ ride, layer, at, only }: { ride: Ride; layer: Layer; at: number; only: string | null }): ReactNode => {
  const [ref, w] = useSize<HTMLDivElement>();
  const H = 58;
  const end = ride.samples.at(-1)!.at;
  const eles = ride.samples.map((s) => s.ele);
  const low = Math.min(...eles);
  const high = Math.max(...eles, low + 100);
  const x = (v: number): number => (v / end) * w;
  const y = (e: number): number => H - 10 - ((e - low) / (high - low)) * (H - 18);
  const here = nearest(ride, at);
  return (
    <div ref={ref}>
      <svg width={w} height={H} aria-hidden>
        <polygon points={`0,${H - 6} ${ride.samples.map((s) => `${x(s.at).toFixed(1)},${y(s.ele).toFixed(1)}`).join(' ')} ${w},${H - 6}`} fill="#2b473c" />
        {ride.samples.map((s, i) => {
          const c = layer.classes.find((k) => k.key === layer.of(s));
          return c && i > 0 && (only === null || only === c.key) ? <line key={s.at} x1={x(ride.samples[i - 1]!.at)} y1={y(ride.samples[i - 1]!.ele)} x2={x(s.at) + 0.4} y2={y(s.ele)} stroke={c.color} strokeWidth={4} /> : null;
        })}
        <line x1={x(at)} x2={x(at)} y1={0} y2={H - 6} stroke="#fff" strokeWidth={1.5} />
        <circle cx={x(at)} cy={y(here.ele)} r={6} fill="#fff" stroke="#10201b" strokeWidth={2} />
      </svg>
    </div>
  );
};

export const VariantC = (): ReactNode => {
  const [ride, setRide] = useState(rides[0]!);
  const [layer, setLayer] = useState(LAYERS[0]!);
  const [only, setOnly] = useState<string | null>(null);
  const [at, setAt] = useState(() => (rides[0]!.route.climbs[0]?.to ?? 8000));
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const scene = useRef<Scene | null>(null);
  const wide = useWide();

  useEffect(() => {
    const paint = (list: Label[]): void => {
      const box = labels.current;
      if (!box) return;
      while (box.children.length < list.length) box.append(document.createElement('span'));
      [...box.children].forEach((child, i) => {
        const element = child as HTMLElement;
        const label = list[i];
        element.style.opacity = label?.show ? '1' : '0';
        if (label) {
          if (element.textContent !== label.name) element.textContent = label.name;
          element.className = label.kind;
          element.style.transform = `translate(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px) translate(-50%, -120%)`;
        }
      });
    };
    try { scene.current = createScene(host.current!, paint, calm()); } catch { setFailed(true); }
    return () => { scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => {
    const measure = (): void => scene.current?.setInset(wide ? panel.current!.offsetWidth + 24 : 0, wide ? 0 : panel.current!.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [wide]);
  useEffect(() => {
    scene.current?.setRide(ride, (s) => {
      const c = layer.classes.find((k) => k.key === layer.of(s));
      return c && (only === null || only === c.key) ? { color: c.color, height: layer.height(s) } : { color: '#fff', height: 0 };
    });
  }, [ride, layer, only]);
  const here = nearest(ride, at);
  useEffect(() => { scene.current?.setHere(here); }, [here]);
  const lengths = useMemo(() => {
    const step = ride.samples[1]!.at;
    return Object.fromEntries(layer.classes.map((c) => [c.key, ride.samples.filter((s) => layer.of(s) === c.key).length * step]));
  }, [ride, layer]);
  const say = { climbs: `${here.grade > 0 ? '+' : ''}${here.grade.toFixed(0)} % slope`, surface: SURFACE_LABEL[here.surface], traffic: TRAFFIC_LABEL[here.traffic], wind: windWord(here.wind) }[layer.key];

  return (
    <main className="c">
      <div ref={host} className="c-scene" role="img" aria-label={`3D map of ${ride.name}. Drag to turn it.`} />
      <div ref={labels} className="c-labels" aria-hidden />
      {failed ? <p className="c-failed">This browser can’t draw the 3D map.</p> : null}
      <nav className="c-rides" aria-label="Rides">
        {rides.map((r) => (
          <button key={r.key} type="button" aria-pressed={r === ride} onClick={() => { setRide(r); setOnly(null); setAt(r.route.climbs[0]?.to ?? 8000); }}>{r.profile}</button>
        ))}
      </nav>
      <section ref={panel} className="c-panel">
        <header>
          <h1>{ride.name}</h1>
          <p>{ride.km.toFixed(0)} km, {span(ride.minutes)}, {ride.ascent} m up. Home at {clock(ride, ride.minutes)}.</p>
        </header>
        <div className="c-layers" role="group" aria-label="Show on the map">
          {LAYERS.map((l) => <button key={l.key} type="button" aria-pressed={l === layer} onClick={() => { setLayer(l); setOnly(null); }}>{l.name}</button>)}
        </div>
        <div className="c-key" role="group" aria-label={`${layer.name}, tap to show one alone`}>
          {layer.classes.filter((c) => lengths[c.key]! > 0 || layer.key !== 'surface').map((c) => (
            <button key={c.key} type="button" aria-pressed={only === c.key} disabled={lengths[c.key] === 0} onClick={() => setOnly(only === c.key ? null : c.key)}>
              <i style={{ background: c.color }} /><span>{c.label}</span><b>{km(lengths[c.key]!)} km</b>
            </button>
          ))}
        </div>
        {wide ? <p className="c-note">{layer.note}. Tap a line above to see it alone, drag the map to turn it.</p> : null}
        <Scrub ride={ride} at={at} onChange={setAt}><Strip ride={ride} layer={layer} at={at} only={only} /></Scrub>
        <p className="c-here"><b>{say}</b><span>{km(at)} km, {clock(ride, here.minute)}, {degrees(ride, here.minute)}</span></p>
        <small>© OpenStreetMap, OpenFreeMap, Mapzen terrain</small>
      </section>
    </main>
  );
};

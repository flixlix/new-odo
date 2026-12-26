import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { boxOf, fit, metresBetween, places } from './geo.ts';
import type { Palette } from './geo.ts';
import { land } from './land-data.ts';
import { atMinute, clock, km, nearest, rides, runs, shareOf, span, temperatureAt } from './rides.ts';
import type { Ride, Sample } from './rides.ts';
import { Back, INK, LandMap, calm, dayOf, segments, steepColor, useSize, useWide } from './shared.tsx';

/** B: one answer at a time, then the ride as an itinerary. The elevation profile stands upright and is the page's spine. */

type Look = { line: string; field: string; ink: string; shade: string; ask: string };
const LOOKS: Record<string, Look> = {
  chill: { ask: 'Take it easy', field: '#1b7a59', ink: '#ffffff', line: '#0c5239', shade: '#125c42' },
  climb: { ask: 'More climbing', field: '#4d4764', ink: '#ffffff', line: '#4d4764', shade: '#37324a' },
  fast: { ask: 'Fast and flat', field: '#ff8748', ink: '#1d1410', line: '#cf4d10', shade: '#e96c2a' },
  swim: { ask: 'End up at the lake', field: '#a6d2ef', ink: '#10232f', line: '#17649c', shade: '#7fb8dd' },
};
const LIGHT: Palette = {
  forest: '#c3ddb0', halo: '#e4efd6', land: '#e4efd6', minor: '#f6f8ef', road: '#ffffff', text: '#3f4d40', town: '#f3eddb', water: '#9fcdec',
};

/** Villages the ride goes through, in order. */
const villages = (ride: Ride): { name: string; at: number }[] =>
  places(land).flatMap((p) => {
    const best = ride.samples.reduce((a, s) => (metresBetween(s, p) < metresBetween(a, p) ? s : a));
    return metresBetween(best, p) < 650 && best.at > 1500 && best.at < ride.samples.at(-1)!.at - 2000 ? [{ at: best.at, name: p.name }] : [];
  }).toSorted((a, b) => a.at - b.at);

const Loop = ({ ride, look }: { ride: Ride; look: Look }): ReactNode => {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const { project } = fit(boxOf(ride.samples), Math.max(1, w), Math.max(1, h), { bottom: 26, left: 38, right: 38, top: 26 });
  const line = ride.samples.map((s) => project(s.lon, s.lat).map((n) => n.toFixed(1)).join(',')).join(' ');
  const [hx, hy] = project(ride.samples[0]!.lon, ride.samples[0]!.lat);
  const taken: [number, number, number][] = [[hx - 16, hx + 16, hy]];
  return (
    <div ref={ref} className="b-loop">
      {w > 0 && h > 60 ? (
        <svg width={w} height={h} role="img" aria-label={`The loop through ${villages(ride).map((v) => v.name).join(', ')}`}>
          <polyline points={line} fill="none" stroke={look.shade} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />
          <polyline key={ride.key} className="b-draw" points={line} pathLength={1} fill="none" stroke={look.ink} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />
          {villages(ride).map((v) => {
            const s = nearest(ride, v.at);
            const [x, y] = project(s.lon, s.lat);
            const right = x < w / 2;
            const wide = v.name.length * 8 + 16;
            const [from, to] = right ? [x - 8, x + wide] : [x - wide, x + 8];
            if (taken.some(([a, b, c]) => from < b && to > a && Math.abs(c - y) < 24)) return null;
            taken.push([from, to, y]);
            const room = right ? w - x : x;
            return room < v.name.length * 7.5 + 20 ? null : (
              <g key={v.name}>
                <circle cx={x} cy={y} r={5} fill={look.field} stroke={look.ink} strokeWidth={2.5} />
                <text x={x + (right ? 12 : -12)} y={y + 4.5} textAnchor={right ? 'start' : 'end'} fontSize={14} fontWeight={600} fill={look.ink} stroke={look.field} strokeWidth={5} paintOrder="stroke">{v.name}</text>
              </g>
            );
          })}
          <circle cx={hx} cy={hy} r={10} fill={look.ink} />
          <circle cx={hx} cy={hy} r={4} fill={look.field} />
        </svg>
      ) : null}
    </div>
  );
};

const Skyline = ({ ride, look }: { ride: Ride; look: Look }): ReactNode => {
  const low = Math.min(...ride.samples.map((s) => s.ele)) - 25;
  const points = ride.samples.map((s) => `${((s.at / ride.samples.at(-1)!.at) * 100).toFixed(2)},${(100 - ((s.ele - low) / 620) * 100).toFixed(2)}`).join(' ');
  return <svg className="b-sky" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><polygon points={`0,100 ${points} 100,100`} fill={look.shade} /></svg>;
};

const summary = (ride: Ride): string => {
  const climbs = ride.route.climbs.filter((c) => c.ascent > 25).length;
  const calmShare = Math.round(shareOf(ride, (s) => s.traffic !== 'cars') * 100);
  const temps = [0, 0.25, 0.5, 0.75, 1].map((t) => temperatureAt(ride, t * ride.minutes)).filter((t) => t !== null);
  return `${ride.km.toFixed(0)} km with ${climbs === 0 ? 'no real climb' : climbs === 1 ? 'one climb' : `${climbs} climbs`}, ${calmShare} % on quiet or car-free roads. ${temps.length ? `It will be ${Math.min(...temps)} to ${Math.max(...temps)}°.` : ''}`;
};

const Home = ({ ride, setRide, onOpen }: { ride: Ride; setRide: (r: Ride) => void; onOpen: () => void }): ReactNode => {
  const look = LOOKS[ride.key]!;
  return (
    <main className="b b-home" style={{ '--field': look.field, '--ink': look.ink, '--shade': look.shade } as CSSProperties}>
      <Skyline ride={ride} look={look} />
      <div className="b-words">
        <p>{dayOf(ride)}</p>
        <h1>Leave at {clock(ride, 0)}, home by {clock(ride, ride.minutes)}</h1>
        <p>{summary(ride)}</p>
      </div>
      <Loop ride={ride} look={look} />
      <div className="b-acts">
        <button type="button" className="b-go" onClick={onOpen}>See how it goes</button>
        <p>Or rather</p>
        <div className="b-asks">
          {rides.filter((r) => r !== ride).map((r) => <button key={r.key} type="button" onClick={() => setRide(r)}>{LOOKS[r.key]!.ask}</button>)}
        </div>
      </div>
    </main>
  );
};

type Moment = { minute: number; title: string; text: string; big?: string; unit?: string; weight: number };

const moments = (ride: Ride): Moment[] => {
  const { samples, route } = ride;
  const end = samples.at(-1)!;
  const towns = villages(ride);
  const near = (at: number): string | undefined => towns.filter((t) => t.at <= at + 300).at(-1)?.name;
  const list: Moment[] = [];
  const named = new Set<string>();
  for (const climb of route.climbs.filter((c) => c.ascent > 25)) {
    const a = nearest(ride, climb.from);
    const b = nearest(ride, climb.to);
    const place = near(climb.from);
    const fresh = place !== undefined && !named.has(place);
    if (fresh) named.add(place);
    const loose = samples.filter((s) => s.at >= climb.from && s.at <= climb.to && s.surface !== 'paved').length / Math.max(1, samples.filter((s) => s.at >= climb.from && s.at <= climb.to).length);
    list.push({
      big: `${Math.round(climb.ascent)}`, minute: a.minute, title: fresh ? `Climb after ${place}` : list.length === 0 ? 'First climb' : 'And up again',
      text: `${km(climb.to - climb.from)} km at ${climb.averageGrade.toFixed(0)} %, about ${Math.max(1, Math.round(b.minute - a.minute))} minutes.${loose > 0.5 ? ' Mostly on gravel.' : ''}`, unit: 'm up', weight: climb.ascent,
    });
  }
  const top = samples.reduce((a, s) => (s.ele > a.ele ? s : a));
  list.push({ big: `${Math.round(top.ele)}`, minute: top.minute, text: `The highest point, ${km(top.at)} km in.`, title: 'Top of the ride', unit: 'm', weight: 90 });
  for (const run of runs(samples, (s) => (s.surface === 'gravel' || s.surface === 'rough' ? 'loose' : 'paved')).filter((r) => r.value === 'loose' && r.to - r.from > 900).toSorted((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 2)) {
    list.push({ big: km(run.to - run.from), minute: nearest(ride, run.from).minute, text: `The asphalt ends for ${span(nearest(ride, run.to).minute - nearest(ride, run.from).minute)}.`, title: 'Gravel begins', unit: 'km', weight: 55 });
  }
  for (const run of runs(samples, (s) => s.wind < -8).filter((r) => r.value && r.to - r.from > 2500).slice(0, 1)) {
    list.push({ big: `${Math.round(Math.max(...samples.filter((s) => s.at >= run.from && s.at <= run.to).map((s) => -s.wind)))}`, minute: nearest(ride, run.from).minute, text: `Head down for ${km(run.to - run.from)} km.`, title: 'Into the wind', unit: 'km/h', weight: 70 });
  }
  for (const run of runs(samples, (s) => s.surface === 'ferry').filter((r) => r.value)) {
    list.push({ big: km(run.to - run.from), minute: nearest(ride, run.from).minute, text: 'Sit down, the boat does this part.', title: 'Ferry across the lake', unit: 'km', weight: 150 });
  }
  for (const stop of route.stops) list.push({ minute: nearest(ride, stop.at).minute, text: `The stop you asked for, ${km(stop.at)} km in.`, title: stop.label, weight: 200 });
  for (const town of towns) list.push({ minute: nearest(ride, town.at).minute, text: `${km(town.at)} km in.`, title: town.name, weight: 10 });
  list.push({ minute: 0, text: ride.conditions.forecast?.weatherText ?? '', title: 'Off you go', weight: 999 });
  list.push({ big: ride.km.toFixed(0), minute: end.minute, text: `${ride.ascent} m climbed, ${span(ride.minutes)} on the bike.`, title: 'Home', unit: 'km', weight: 999 });
  // The strongest moments win where several fall into the same minutes.
  const kept: Moment[] = [];
  for (const m of list.toSorted((a, b) => b.weight - a.weight)) if (kept.every((k) => Math.abs(k.minute - m.minute) > 8.6)) kept.push(m);
  const order = kept.toSorted((a, b) => a.minute - b.minute);
  // Quiet stretches get a line too, so the way never goes silent for long.
  return order.flatMap((m, i) => {
    const next = order[i + 1];
    if (next === undefined || next.minute - m.minute < 18.5) return [m];
    const middle = (m.minute + next.minute) / 2;
    const part = samples.filter((s) => s.minute > m.minute && s.minute < next.minute);
    const most = <T,>(pick: (s: Sample) => T): T => part.map(pick).toSorted((a, b) => part.filter((s) => pick(s) === b).length - part.filter((s) => pick(s) === a).length)[0]!;
    const title = { cars: 'On the main road', free: 'No cars around', quiet: 'Quiet roads' }[most((s) => s.traffic)];
    const wind = part.reduce((sum, s) => sum + s.wind, 0) / part.length;
    return [m, { minute: middle, text: `Mostly ${most((s) => s.surface) === 'paved' ? 'asphalt' : 'gravel'}${wind > 3 ? ', with the wind behind you' : wind < -3 ? ', against the wind' : ''}.`, title, weight: 5 }];
  });
};

const PX = 13;

const Detail = ({ ride, onBack }: { ride: Ride; onBack: () => void }): ReactNode => {
  const look = LOOKS[ride.key]!;
  const list = useMemo(() => moments(ride), [ride]);
  const [minute, setMinute] = useState(0);
  const scroller = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const wide = useWide();
  const rail = wide ? 210 : 108;
  const height = ride.minutes * PX;
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const on = (): void => {
      const box = track.current!.getBoundingClientRect();
      const line = element.getBoundingClientRect();
      const mark = wide ? line.top + line.height * 0.4 : line.top + innerHeight * 0.36 + 92;
      setMinute(Math.max(0, Math.min(ride.minutes, (mark - box.top) / PX)));
    };
    on();
    element.addEventListener('scroll', on, { passive: true });
    return () => element.removeEventListener('scroll', on);
  }, [ride, wide]);
  const here = atMinute(ride, minute);
  const low = Math.min(...ride.samples.map((s) => s.ele));
  const high = Math.max(...ride.samples.map((s) => s.ele), low + 120);
  const x = (s: Sample): number => 14 + ((s.ele - low) / (high - low)) * (rail - 30);
  const pts = (l: Sample[]): string => l.map((s) => `${x(s).toFixed(1)},${(s.minute * PX).toFixed(1)}`).join(' ');
  const quarters = Array.from({ length: Math.floor(ride.minutes / 15) + 1 }, (_, i) => i * 15);
  return (
    <main ref={scroller} className="b b-detail" style={{ '--field': look.field, '--ink': look.ink, '--rail': `${rail}px`, '--shade': look.shade } as CSSProperties}>
      <div className="b-pin">
        <LandMap frame={ride.samples} palette={LIGHT} dot={here} names={wide ? 9 : 4} pad={{ bottom: wide ? 60 : 24, left: 40, right: 40, top: wide ? 60 : 26 }}
          lines={[{ casing: '#fff', color: look.line, ride, width: 5 }]} />
        <Back onClick={onBack} />
        <p className="b-here"><b>{clock(ride, minute)}</b><span>{km(here.at)} km</span><span>{Math.round(here.ele)} m</span></p>
      </div>
      <div className="b-body">
        <h1>{ride.name}</h1>
        <p className="b-steepkey">{(['3 %', '6 %', '9 %'] as const).map((t, i) => <span key={t}><i style={{ background: INK.steep[i + 1] }} />over {t}</span>)}</p>
        <div ref={track} className="b-track" style={{ height }}>
          <svg width={rail} height={height} role="img" aria-label="Elevation along the ride, from top to bottom">
            {quarters.map((q) => <line key={q} x1={0} x2={rail} y1={q * PX} y2={q * PX} stroke="#dbe1dc" />)}
            {segments(ride.samples, steepColor).map((s) => (
              <polygon key={s.points[0]!.at} points={`0,${s.points[0]!.minute * PX} ${pts(s.points)} 0,${s.points.at(-1)!.minute * PX}`} fill={s.color === INK.steep[0] ? '#dfe7e1' : s.color} />
            ))}
            <polygon points={`0,0 ${pts(ride.samples.filter((s) => s.minute <= minute))} 0,${minute * PX}`} fill={look.shade} opacity={0.28} />
            <polyline points={pts(ride.samples)} fill="none" stroke="#14211c" strokeWidth={2} />
            <circle cx={x(here)} cy={minute * PX} r={8} fill="#14211c" stroke="#fff" strokeWidth={3} />
          </svg>
          <ol>
            {list.map((m, i) => (
              <li key={m.minute} className={m.weight <= 10 ? 'small' : ''} data-now={minute >= m.minute && minute < (list[i + 1]?.minute ?? 1e9)} style={{ top: m.minute * PX }}>
                <button type="button" onClick={() => {
                  const element = scroller.current!;
                  const mark = wide ? element.clientHeight * 0.4 : innerHeight * 0.36 + 92;
                  const top = track.current!.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop;
                  element.scrollTo({ behavior: calm() ? 'auto' : 'smooth', top: top + m.minute * PX - mark + 4 });
                }}>
                  <time>{clock(ride, m.minute)}</time>
                  <b>{m.title}</b>
                  {m.big ? <strong>{m.big}<small> {m.unit}</small></strong> : null}
                  <span>{m.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <section className="b-bring"><h2>Before you leave</h2><ul>{ride.conditions.prepare.map((p) => <li key={p.kind}><b>{p.title}</b><span>{p.text}</span></li>)}</ul></section>
      </div>
    </main>
  );
};

export const VariantB = (): ReactNode => {
  const [ride, setRide] = useState(rides[0]!);
  const [open, setOpen] = useState(false);
  return open ? <Detail ride={ride} onBack={() => setOpen(false)} /> : <Home ride={ride} setRide={setRide} onOpen={() => setOpen(true)} />;
};

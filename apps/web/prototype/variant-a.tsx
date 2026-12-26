import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import type { Palette } from './geo.ts';
import { SURFACE_LABEL, STEEP_LABEL, TRAFFIC_LABEL, clock, km, minuteOf, nearest, rides, runs, shareOf, span, steep, windWord } from './rides.ts';
import type { Ride, Run, Sample, Surface, Traffic } from './rides.ts';
import { Back, INK, LandMap, Scrub, dayOf, degrees, segments, steepColor, useSize, useTween, useWide, windColor } from './shared.tsx';

/** A: one axis. Every ride is compared on one clock, every fact about a ride sits on one line of kilometres. */

const PAPER: Palette = {
  forest: '#dfeadb', halo: '#ffffff', land: '#f3f6f0', minor: '#e1e6dd', road: '#cfd6cb', text: '#55625b', town: '#e8e6dc', water: '#c4dff0',
};
const GREEN = '#088559';

const CompareRow = ({ ride, active, width, longest, low, high, onSelect, onOpen }: {
  ride: Ride; active: boolean; width: number; longest: number; low: number; high: number; onSelect: () => void; onOpen: () => void;
}): ReactNode => {
  const H = 58;
  const x = (minute: number): number => (minute / longest) * (width - 2);
  const y = (ele: number): number => H - 6 - ((ele - low) / (high - low)) * (H - 10);
  const line = (list: Sample[]): string => list.map((s) => `${x(s.minute).toFixed(1)},${y(s.ele).toFixed(1)}`).join(' ');
  return (
    <button type="button" className="a-row" aria-pressed={active} onClick={active ? onOpen : onSelect}>
      <span className="a-row-head">
        <b>{ride.profile}</b>
        <span>{ride.km.toFixed(0)} km, {ride.ascent} m up</span>
      </span>
      <svg width={width} height={H} aria-hidden>
        <polygon points={`0,${H} ${line(ride.samples)} ${x(ride.minutes)},${H}`} fill={active ? '#e3efe9' : '#eef1ee'} />
        {active
          ? segments(ride.samples, steepColor).map((s) => <polyline key={s.points[0]!.at} points={line(s.points)} fill="none" stroke={s.color === INK.steep[0] ? '#14211c' : s.color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />)
          : <polyline points={line(ride.samples)} fill="none" stroke="#9aa7a1" strokeWidth={2} strokeLinejoin="round" />}
        <line x1={x(ride.minutes)} x2={x(ride.minutes)} y1={8} y2={H} stroke={active ? '#14211c' : '#9aa7a1'} strokeWidth={2} />
      </svg>
      <span className={width - x(ride.minutes) > 92 ? 'a-home' : 'a-home left'} style={{ left: x(ride.minutes) }}><span>Home {clock(ride, ride.minutes)}</span></span>
    </button>
  );
};

const Home = ({ active, setActive, onOpen }: { active: Ride; setActive: (r: Ride) => void; onOpen: () => void }): ReactNode => {
  const [ref, w] = useSize<HTMLDivElement>();
  const longest = Math.max(...rides.map((r) => r.minutes)) * 1.12;
  const all = useMemo(() => rides.flatMap((r) => r.samples), []);
  const wide = useWide();
  const low = Math.min(...all.map((s) => s.ele));
  const high = Math.max(...all.map((s) => s.ele));
  const hours = Array.from({ length: Math.floor(longest / 60) + 1 }, (_, i) => i * 60);
  return (
    <main className="a a-start">
      <LandMap frame={all} palette={PAPER} names={wide ? 9 : 5} pad={{ bottom: 22, left: 24, right: 24, top: 22 }} onPick={setActive}
        lines={[...rides.filter((r) => r !== active).map((ride) => ({ color: '#93a29b', ride, width: 2 })), { casing: '#fff', color: GREEN, ride: active, width: 4.5 }]} />
      <section className="a-list">
        <h1>Four rides, and when each brings you home</h1>
        <p className="soft">{dayOf(active)}, leaving at {clock(active, 0)}</p>
        <div ref={ref} className="a-clock">
          <div className="a-hours" aria-hidden>
            {hours.map((m) => <span key={m} style={{ left: `${(m / longest) * 100}%` }}>{clock(active, m)}</span>)}
          </div>
          {w > 0 ? rides.map((ride) => (
            <CompareRow key={ride.key} ride={ride} active={ride === active} width={w} longest={longest} low={low} high={high} onSelect={() => setActive(ride)} onOpen={onOpen} />
          )) : null}
        </div>
        <button type="button" className="main" onClick={onOpen}>Open this ride</button>
      </section>
    </main>
  );
};

const merge = <T,>(list: Run<T>[], least: number): Run<T>[] => list.reduce<Run<T>[]>((out, run) => {
  const last = out.at(-1);
  if (last && (run.to - run.from < least || last.value === run.value)) last.to = run.to;
  else out.push({ ...run });
  return out;
}, []);

/** Places where two or more things come together. This is what separate charts could never show. */
const spots = (ride: Ride): { from: number; to: number; title: string; text: string }[] =>
  merge(runs(ride.samples, (s) => {
    const parts = [s.grade >= 4 ? 'climbing' : '', s.surface === 'paved' || s.surface === 'ferry' ? '' : 'loose', s.wind < -5 ? 'headwind' : '', s.traffic === 'cars' ? 'cars' : ''].filter(Boolean);
    return parts.length > 1 ? parts.join(' ') : '';
  }), 250).filter((r) => r.value !== '' && r.to - r.from > 350).map((r) => {
    const inside = ride.samples.filter((s) => s.at >= r.from && s.at <= r.to);
    const top = Math.max(...inside.map((s) => s.grade));
    const words = [
      r.value.includes('climbing') ? `up to ${top.toFixed(0)} % steep` : '',
      r.value.includes('loose') ? 'off the asphalt' : '',
      r.value.includes('headwind') ? 'into the wind' : '',
      r.value.includes('cars') ? 'with cars around' : '',
    ].filter(Boolean);
    const text = `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
    return { from: r.from, text: text[0]!.toUpperCase() + text.slice(1), title: `Km ${km(r.from)} to ${km(r.to)}`, to: r.to };
  }).toSorted((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, 4).toSorted((a, b) => a.from - b.from);

const Lane = ({ list: all, least, x, w, y, h, color, label }: {
  list: Run<string>[]; least: number; x: (at: number) => number; w: number; y: number; h: number; color: (v: string) => string; label: (v: string) => string;
}): ReactNode => (
  <g>
    {merge(all, least).map((run) => {
      const a = Math.max(0, x(run.from));
      const b = Math.min(w, x(run.to));
      if (b - a < 0.6) return null;
      const text = label(run.value);
      return (
        <g key={run.from}>
          <rect x={a} y={y} width={Math.max(0.8, b - a - 2)} height={h} rx={3} fill={color(run.value)} />
          {b - a > text.length * 7.2 + 14 ? <text x={a + 8} y={y + h / 2 + 4.5} fontSize={12.5} fontWeight={600} fill={['#b4bfba', '#c98a1b'].includes(color(run.value)) ? '#14211c' : '#fff'}>{text}</text> : null}
        </g>
      );
    })}
  </g>
);

const Chart = ({ ride, at, setAt, range }: { ride: Ride; at: number; setAt: (at: number) => void; range: [number, number] }): ReactNode => {
  const [ref, w] = useSize<HTMLDivElement>();
  const [from, to] = useTween(range);
  const wide = useWide();
  const x = (v: number): number => ((v - from) / (to - from)) * w;
  const E = wide ? 190 : 150;
  const lows = ride.samples.map((s) => s.ele);
  const low = Math.min(...lows);
  const high = Math.max(...lows, low + 90);
  const y = (ele: number): number => E - 8 - ((ele - low) / (high - low)) * (E - 34);
  const visible = ride.samples.filter((s) => s.at >= from - 400 && s.at <= to + 400);
  const line = (list: Sample[]): string => list.map((s) => `${x(s.at).toFixed(1)},${y(s.ele).toFixed(1)}`).join(' ');
  const here = nearest(ride, at);
  const step = [0.2, 0.5, 1, 2, 5, 10].find((s) => (to - from) / 1000 / s <= (wide ? 12 : 6)) ?? 10;
  const ticks = Array.from({ length: 60 }, (_, i) => (Math.ceil(from / 1000 / step) + i) * step).filter((t) => t * 1000 <= to);
  const S = E + 26; const T = S + 48; const W = T + 48; const C = W + 66;
  const hours = (ride.conditions.forecast?.tiles ?? []).flatMap((t) => {
    if (t.type !== 'hour') return [];
    const minute = Math.max(0, minuteOf(ride, t.time));
    return minute > ride.minutes ? [] : [{ at: (ride.samples.find((s) => s.minute >= minute) ?? ride.samples[0]!).at, minute, t }];
  }).filter((h, i, list) => i === 0 || h.at - list[i - 1]!.at > 1500);
  const gust = Math.max(12, ...ride.samples.map((s) => Math.abs(s.wind)));
  const title = (text: string, ty: number): ReactNode => <text x={0} y={ty} fontSize={12.5} fill="#55625b">{text}</text>;
  return (
    <div ref={ref} className="a-chart">
      <Scrub ride={ride} at={at} from={range[0]} to={range[1]} onChange={setAt}>
        <svg width={w} height={C + 42} aria-hidden>
          {[low, (low + high) / 2, high].map((e) => <line key={e} x1={0} x2={w} y1={y(e)} y2={y(e)} stroke="#e4e9e5" />)}
          {segments(visible, steepColor).map((s) => (
            <polygon key={s.points[0]!.at} points={`${x(s.points[0]!.at)},${E} ${line(s.points)} ${x(s.points.at(-1)!.at)},${E}`} fill={s.color === INK.steep[0] ? '#e9eeea' : s.color} />
          ))}
          <polyline points={line(visible)} fill="none" stroke="#14211c" strokeWidth={2} strokeLinejoin="round" />
          <text x={w} y={y(high) - 5} textAnchor="end" fontSize={12} fill="#55625b" stroke="#fff" strokeWidth={3} paintOrder="stroke">{Math.round(high)} m</text>
          <text x={w} y={y(low) - 5} textAnchor="end" fontSize={12} fill="#55625b" stroke="#fff" strokeWidth={3} paintOrder="stroke">{Math.round(low)} m</text>
          {title('Surface', S)}
          <Lane least={(to - from) * 0.012} list={runs(visible, (s) => s.surface)} x={x} w={w} y={S + 7} h={22} color={(v) => INK.surface[v as Surface]} label={(v) => SURFACE_LABEL[v as Surface]} />
          {title('Traffic', T)}
          <Lane least={(to - from) * 0.012} list={runs(visible, (s) => s.traffic)} x={x} w={w} y={T + 7} h={22} color={(v) => INK.traffic[v as Traffic]} label={(v) => TRAFFIC_LABEL[v as Traffic]} />
          {title('Wind: up pushes you, down holds you back', W)}
          <line x1={0} x2={w} y1={W + 30} y2={W + 30} stroke="#b4bfba" />
          {visible.filter((_, i) => i % (wide ? 3 : 5) === 0).map((s) => {
            const size = (Math.abs(s.wind) / gust) * 21;
            return size < 1 ? null : <rect key={s.at} x={x(s.at)} width={Math.max(2, (w / (to - from)) * (ride.samples[1]!.at) * (wide ? 3 : 5) - 2)} y={s.wind > 0 ? W + 30 - size : W + 30} height={size} rx={1.5} fill={windColor(s.wind)} />;
          })}
          {hours.map((h) => x(h.at) < -5 || x(h.at) > w - 72 ? null : (
            <text key={h.at} x={Math.max(0, x(h.at))} y={C + 4} fontSize={12.5} fill="#14211c"><tspan fontWeight={700}>{h.t.type === 'hour' ? Math.round(h.t.temperature) : ''}°</tspan><tspan fill="#55625b"> {clock(ride, h.minute)}</tspan></text>
          ))}
          <line x1={0} x2={w} y1={C + 16} y2={C + 16} stroke="#d5dcd7" />
          {ticks.map((t) => <text key={t} x={Math.min(w - 12, Math.max(4, x(t * 1000)))} y={C + 34} textAnchor="middle" fontSize={12} fill="#55625b">{Number(t.toFixed(1))}</text>)}
          <line x1={x(at)} x2={x(at)} y1={0} y2={C + 16} stroke="#14211c" strokeWidth={1.5} />
          <circle cx={x(at)} cy={y(here.ele)} r={6} fill="#14211c" stroke="#fff" strokeWidth={2} />
        </svg>
      </Scrub>
    </div>
  );
};

const Detail = ({ ride, onBack }: { ride: Ride; onBack: () => void }): ReactNode => {
  const end = ride.samples.at(-1)!.at;
  const [range, setRange] = useState<[number, number]>([0, end]);
  const [at, setAt] = useState(() => ride.route.climbs[0]?.to ?? end / 3);
  const here = nearest(ride, at);
  const list = useMemo(() => spots(ride), [ride]);
  const whole = range[0] === 0 && range[1] === end;
  const zoom = (a: number, b: number): void => {
    const room = Math.max(400, (b - a) * 0.35);
    setRange([Math.max(0, a - room), Math.min(end, b + room)]);
    setAt((a + b) / 2);
  };
  const facts: [string, string, string][] = [
    ['Slope', `${here.grade > 0 ? '+' : ''}${here.grade.toFixed(0)} %`, steep(here.grade) === 0 ? '#c3ccc7' : INK.steep[steep(here.grade)]!],
    ['Surface', SURFACE_LABEL[here.surface], INK.surface[here.surface]],
    ['Traffic', TRAFFIC_LABEL[here.traffic], INK.traffic[here.traffic]],
    ['Wind', windWord(here.wind), windColor(here.wind)],
  ];
  const pct = (test: (s: Sample) => boolean): string => `${Math.round(shareOf(ride, test) * 100)} %`;
  return (
    <main className="a a-detail">
      <header>
        <Back onClick={onBack} />
        <div><h1>{ride.name}</h1><p className="soft">{ride.km.toFixed(0)} km, {span(ride.minutes)}, {ride.ascent} m up. Home at {clock(ride, ride.minutes)}.</p></div>
      </header>
      <LandMap frame={ride.samples} palette={PAPER} pad={{ bottom: 22, left: 24, right: 24, top: 22 }} dot={here} range={whole ? null : range}
        lines={[{ casing: '#fff', color: GREEN, ride, width: 4.5 }]} />
      <section className="a-now" aria-live="off">
        <p><b>{km(at)} km</b> at {clock(ride, here.minute)}, {degrees(ride, here.minute)}</p>
        <dl>{facts.map(([name, value, color]) => <div key={name}><dt>{name}</dt><dd><i style={{ background: color }} />{value}</dd></div>)}</dl>
      </section>
      <nav className="a-zoom" aria-label="Zoom">
        <button type="button" aria-pressed={whole} onClick={() => setRange([0, end])}>Whole ride</button>
        {ride.route.climbs.filter((c) => c.ascent > 25).map((c) => {
          const on = !whole && range[0] <= c.from && range[1] >= c.to && range[1] - range[0] < (c.to - c.from) * 1.8 + 900;
          return <button key={c.from} type="button" aria-pressed={on} onClick={() => zoom(c.from, c.to)}>{Math.round(c.ascent)} m climb at km {(c.from / 1000).toFixed(0)}</button>;
        })}
      </nav>
      <Chart ride={ride} at={at} setAt={setAt} range={range} />
      <section className="a-key" aria-label="Totals">
        <p><span>Slope</span>{([1, 2, 3] as const).map((n) => <em key={n}><i style={{ background: INK.steep[n] }} />{STEEP_LABEL[n]}</em>)}</p>
        <p><span>Surface</span>{(['paved', 'gravel', 'rough', 'ferry'] as const).filter((k) => shareOf(ride, (s) => s.surface === k) > 0).map((k) => <em key={k}><i style={{ background: INK.surface[k] }} />{SURFACE_LABEL[k]} {pct((s) => s.surface === k)}</em>)}</p>
        <p><span>Traffic</span>{(['free', 'quiet', 'cars'] as const).map((k) => <em key={k}><i style={{ background: INK.traffic[k] }} />{TRAFFIC_LABEL[k]} {pct((s) => s.traffic === k)}</em>)}</p>
      </section>
      <section className="a-spots">
        <h2>Where it adds up</h2>
        {list.length === 0 ? <p className="soft">Nothing piles up on this ride.</p> : list.map((s) => (
          <button key={s.from} type="button" onClick={() => zoom(s.from, s.to)}><b>{s.title}</b><span>{s.text}</span></button>
        ))}
        <h2>Bring</h2>
        <p>{ride.conditions.prepare.map((p) => p.title).join(', ')}</p>
      </section>
    </main>
  );
};

export const VariantA = (): ReactNode => {
  const [active, setActive] = useState(rides[0]!);
  const [open, setOpen] = useState(false);
  return open ? <Detail ride={active} onBack={() => setOpen(false)} /> : <Home active={active} setActive={setActive} onOpen={() => setOpen(true)} />;
};

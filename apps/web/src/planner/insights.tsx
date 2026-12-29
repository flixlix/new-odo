import { hardship, sampleElevation } from '@odo/engine';
import type { Departure, RideOutlook } from '@odo/engine';
import { ArrowLeftRight, Clock, CloudRain, Moon, Wind } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JSX } from 'react';

import { Hint } from '#web/components/hint.tsx';
import type { Lens } from '#web/details/lens.ts';
import { gradeAt } from '#web/lib/along.ts';
import { formatClock, formatPercent, toOffsetTime } from '#web/lib/format.ts';

import type { Drawn } from './use-drawing.ts';
import type { RideWeather } from './use-weather.ts';

const minutes = (seconds: number): number => Math.round(Math.abs(seconds) / 60);

const windLine = ({ homeward, windCost }: RideOutlook): string => {
  const cost = minutes(windCost);
  const sum =
    cost === 0 ? 'The wind evens out' : `The wind ${windCost > 0 ? 'costs' : 'saves'} you ${cost} min`;
  if (homeward >= 4) {
    return `${sum}. Headwind first, mostly tailwind on the way home.`;
  }
  return homeward <= -4 ? `${sum}. Tailwind first, but headwind on the way home.` : `${sum}.`;
};

const turnLine = (now: RideOutlook, turned: RideOutlook): string => {
  if (turned.homeward - now.homeward >= 4) {
    return 'The other way round, the headwind comes first and pushes you home.';
  }
  const saved = minutes(now.windCost - turned.windCost);
  return turned.wet < now.wet
    ? 'The other way round, you stay drier.'
    : `The other way round, you save ${saved} min of wind.`;
};

/** Minutes of hardship from which another way or hour is worth proposing. */
const WORTH = 2.5;

const Advice = ({
  icon: Icon,
  text,
  action,
  onAct,
}: {
  readonly icon: LucideIcon;
  readonly text: string;
  readonly action?: string;
  readonly onAct?: () => void;
}): JSX.Element => (
  <li className="flex items-center gap-3 py-2">
    <Icon className="size-5 shrink-0 text-primary" aria-hidden />
    <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-pretty">{text}</span>
    {action === undefined ? null : (
      <button
        type="button"
        className="press h-9 shrink-0 rounded-full bg-tint px-3.5 text-[0.875rem] font-bold text-deep hover:bg-[#d2eadf]"
        onClick={onAct}
      >
        {action}
      </button>
    )}
  </li>
);

const hourName = (time: number): string => formatClock(new Date(time).toISOString());

/** Every hour of the day, and how hard the weather would make the same ride. The lower, the better. */
const Hours = ({
  weather: { departures, moving },
  onStart,
}: {
  readonly weather: RideWeather;
  readonly onStart: (time: string) => void;
}): JSX.Element => {
  const values = departures.map((departure) => departure.hardship);
  const best = Math.min(...values);
  const span = Math.max(12, Math.max(...values) - best);
  return (
    <div className="mt-1 border-t border-line pt-3">
      <p className="text-[0.8125rem] text-muted">
        When to set off: a low bar means little wind, rain, dark and heat
      </p>
      <div className="mt-2 flex h-18 items-end gap-1">
        {departures.map((departure) => {
          const chosen = Math.abs(departure.time - moving.start) < 1_800_000;
          const { rainChance, temperature, windCost } = departure.outlook;
          const label = `Leave at ${hourName(departure.time)}`;
          const sky = `${Math.round(temperature)}°, ${Math.round(rainChance)}% rain, wind ${windCost > 0 ? '+' : '−'}${minutes(windCost)} min`;
          return (
            <Hint key={departure.time} text={label} more={sky}>
              <button
                type="button"
                aria-label={`${label}: ${sky}`}
                aria-pressed={chosen}
                className="press group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                onClick={() => {
                  // This hour has already begun.
                  onStart(toOffsetTime(new Date(Math.max(Date.now(), departure.time))));
                }}
              >
                <span
                  className={`w-full rounded-md transition-[background-color] duration-150 ${departure.hardship - best < 1 ? 'bg-primary' : 'bg-[#c3ccc6] group-hover:bg-muted'} group-aria-pressed:outline-2 group-aria-pressed:outline-offset-1 group-aria-pressed:outline-ink`}
                  style={{ height: `${10 + ((departure.hardship - best) / span) * 66}%` }}
                />
                <span className="numbers text-[0.75rem] leading-none text-muted group-aria-pressed:font-bold group-aria-pressed:text-ink">
                  {new Date(departure.time).getHours()}
                </span>
              </button>
            </Hint>
          );
        })}
      </div>
    </div>
  );
};

/** Few would give up the tailwind home, even for a few minutes less wind. */
const spoilsHome = (now: RideOutlook, turned: RideOutlook): boolean =>
  now.homeward > 0 && turned.homeward < 0;

/** The hour that has already begun is over for good. */
const bestOf = (departures: readonly Departure[]): Departure | undefined =>
  departures.filter(({ time }) => time > Date.now()).toSorted((a, b) => a.hardship - b.hardship)[0];

/** What the day means for this ride, each with the one thing that would make it better. */
export const Insights = ({
  weather,
  onReverse,
  onStart,
}: {
  readonly weather: RideWeather;
  readonly onReverse: () => void;
  readonly onStart: (time: string) => void;
}): JSX.Element | null => {
  const { departures, outlook, reversed, turning } = weather;
  if (outlook === null) {
    return (
      <p className="card px-5 py-4 text-[0.9375rem] text-muted">
        {weather.problem?.message ??
          'There is no forecast for this start time. odo knows the weather for the next two weeks.'}
      </p>
    );
  }
  const best = bestOf(departures);
  const now = hardship(outlook);
  return (
    <section aria-label="Your day" className="card px-5 pt-2.5 pb-4">
      <ul>
        <Advice icon={Wind} text={windLine(outlook)} />
        {outlook.dark >= 0.1 ? (
          <Advice
            icon={Moon}
            text={`${formatPercent(outlook.dark)} of the ride is in the dark. Take lights.`}
          />
        ) : null}
        {outlook.rainChance >= 40 ? (
          <Advice
            icon={CloudRain}
            text={`Rain is likely on the way, up to ${Math.round(outlook.rainChance)}%.`}
          />
        ) : null}
        {turning >= WORTH && reversed !== null && !spoilsHome(outlook, reversed) ? (
          <Advice
            icon={ArrowLeftRight}
            text={turnLine(outlook, reversed)}
            action="Turn around"
            onAct={onReverse}
          />
        ) : null}
        {best !== undefined && now - best.hardship >= WORTH ? (
          <Advice
            icon={Clock}
            text={`Better weather if you leave at ${hourName(best.time)}.`}
            action={`Set ${hourName(best.time)}`}
            onAct={() => {
              onStart(toOffsetTime(new Date(best.time)));
            }}
          />
        ) : null}
      </ul>
      {departures.length > 2 ? <Hours weather={weather} onStart={onStart} /> : null}
    </section>
  );
};

type Fact = { readonly label: string; readonly value: string; readonly lens: Lens };

const factsOf = ({ around, joined, merits, route, shade }: Drawn): Fact[] => {
  const samples = sampleElevation(route.track);
  // The same pieces that the map and the graph colour, unless there is no climb at all.
  const steepest =
    route.climbs.length > 0
      ? Math.max(...route.climbs.map(({ maxGrade }) => maxGrade))
      : Math.max(0, ...samples.map(({ at }) => gradeAt(samples, at)));
  const share = (kind: string): number =>
    around.calm.filter((span) => span.kind === kind).reduce((sum, { from, to }) => sum + to - from, 0) /
    route.distance;
  const water =
    around.scenery.filter(({ kind }) => kind === 'water').reduce((sum, { from, to }) => sum + to - from, 0) /
    route.distance;
  const onRoads = (part: number): string => (around.calm.length === 0 ? '–' : formatPercent(part));
  return [
    { label: 'steepest bit', lens: 'climbs', value: `${Math.round(steepest)}%` },
    { label: 'away from cars', lens: 'traffic', value: onRoads(share('free')) },
    { label: 'on busy roads', lens: 'traffic', value: onRoads(share('busy')) },
    { label: 'cycle paths', lens: 'roads', value: onRoads(merits.cycleways) },
    { label: 'in the woods', lens: 'scenery', value: formatPercent(shade) },
    { label: 'by the water', lens: 'scenery', value: formatPercent(water) },
    {
      label: 'traffic lights',
      lens: 'traffic',
      value: around.calm.length === 0 ? '–' : String(joined.lights.length),
    },
    { label: 'signposted', lens: 'roads', value: onRoads(around.signed) },
    { label: 'ridden twice', lens: 'roads', value: formatPercent(around.doubled) },
  ];
};

/** What riders told us they look for, in one glance. Each shows where on the map. */
export const Facts = ({
  drawn,
  lens,
  onLens,
}: {
  readonly drawn: Drawn;
  readonly lens: Lens;
  readonly onLens: (lens: Lens) => void;
}): JSX.Element => (
  <ul className="card grid grid-cols-3 gap-1 p-2">
    {factsOf(drawn).map((fact) => (
      <li key={fact.label}>
        <button
          type="button"
          aria-pressed={fact.lens === lens}
          className="press flex w-full flex-col rounded-2xl px-3 py-2 text-left leading-tight hover:bg-canvas"
          onClick={() => {
            onLens(fact.lens);
          }}
        >
          <span className="numbers text-[1.0625rem] font-bold">{fact.value}</span>
          <span className="text-[0.8125rem] text-muted">{fact.label}</span>
        </button>
      </li>
    ))}
  </ul>
);

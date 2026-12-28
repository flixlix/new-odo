import type { Conditions, PrepareItem, Route, Stop, Warning } from '@odo/contract';
import { colors } from '@odo/map-style';
import {
  Car,
  Coffee,
  Construction,
  GlassWater,
  Grid3x3,
  Lightbulb,
  Moon,
  Mountain,
  OctagonAlert,
  OctagonX,
  Shirt,
  Snowflake,
  Sun,
  Umbrella,
  UmbrellaOff,
  Utensils,
  Waves,
  Wind,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JSX } from 'react';

import type { Stretch } from '#web/lib/along.ts';
import { formatMark, formatRange } from '#web/lib/format.ts';
import { STOP_NAME } from '#web/lib/options.ts';

import { Part } from './part.tsx';

const PREPARE_ICON: Readonly<Record<PrepareItem['kind'], LucideIcon>> = {
  food: Utensils,
  lights: Lightbulb,
  no_rain_jacket: UmbrellaOff,
  rain_jacket: Umbrella,
  warm_layer: Shirt,
  water: GlassWater,
};

export const Prepare = ({ conditions }: { readonly conditions: Conditions }): JSX.Element => (
  <Part title="Prepare" text="Here’s what you should take with you on your ride.">
    <ul className="space-y-4">
      {conditions.prepare.map((item) => {
        const Icon = PREPARE_ICON[item.kind];
        return (
          <li key={item.kind} className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-deep">
              <Icon className="size-5.5" aria-hidden />
            </span>
            <span className="pt-0.5">
              <span className="block font-bold">{item.title}</span>
              <span className="block text-[0.9375rem] font-normal text-pretty text-muted">{item.text}</span>
            </span>
          </li>
        );
      })}
    </ul>
  </Part>
);

const WARNING_LOOK: Readonly<Record<Warning['kind'], readonly [LucideIcon, string, string]>> = {
  blocked: [OctagonX, colors.danger, '#fff'],
  cobblestones: [Grid3x3, colors.warningNeutral, '#fff'],
  construction: [Construction, colors.warningConstruction, colors.text],
  dark: [Moon, colors.warningWind, '#fff'],
  hazard: [OctagonAlert, colors.danger, '#fff'],
  ice: [Snowflake, colors.roadStreet, '#fff'],
  rain: [Umbrella, colors.roadStreet, '#fff'],
  sun: [Sun, colors.warningSun, '#fff'],
  traffic: [Car, colors.warningNeutral, '#fff'],
  wind: [Wind, colors.warningWind, '#fff'],
};

type RealStop = Exclude<Stop, 'none'>;

const STOP_ICON: Readonly<Record<RealStop, LucideIcon>> = {
  cafe: Coffee,
  swim: Waves,
  viewpoint: Mountain,
  water: GlassWater,
};

const STOP_WORDS: Readonly<Record<RealStop, readonly [string, string]>> = {
  cafe: ['No café on this one', 'odo found none that fits this loop. Another ride may have one.'],
  swim: [
    'No swimming spot on this one',
    'odo found no place to swim that fits this loop. Another ride may have one.',
  ],
  viewpoint: ['No viewpoint on this one', 'odo found none that fits this loop. Another ride may have one.'],
  water: ['No drinking water on the way', 'odo found none that fits this loop. Fill your bottles at home.'],
};

const UNKNOWN = 'The map service is not answering. Try again later.';

const SOUGHT: Readonly<Record<RealStop, string>> = {
  cafe: 'a café',
  swim: 'a swimming spot',
  viewpoint: 'a viewpoint',
  water: 'drinking water',
};

/** Where the break is that the rider asked for, or that there is none. */
export const PlannedStop = ({ route }: { readonly route: Route }): JSX.Element | null => {
  const { stop: wish } = route.wishes;
  const [stop] = route.stops;
  const kind = stop?.kind ?? (wish === 'none' ? null : wish);
  if (kind === null) {
    return null;
  }
  const Icon = STOP_ICON[kind];
  const missing =
    route.stopUnknown === true ? [`Could not look for ${SOUGHT[kind]}`, UNKNOWN] : STOP_WORDS[kind];
  const [title, text] =
    stop === undefined ? missing : [stop.label, `${STOP_NAME[kind]} after ${formatMark(stop.at)}`];
  return (
    <section className="card mt-3 flex items-start gap-3.5 px-5 py-4.5">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full ${stop === undefined ? 'bg-recess text-muted' : 'bg-tint text-deep'}`}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{title}</h2>
        <p className="text-[0.9375rem] text-pretty text-muted">{text}</p>
      </div>
    </section>
  );
};

/** Warnings that say the same, and every place they are about. */
type Notice = { readonly warning: Warning; readonly places: readonly Stretch[] };

const noticesOf = (warnings: readonly Warning[]): Notice[] => {
  const notices = new Map<string, Notice>();
  for (const warning of warnings) {
    const { kind, title, text, from, to } = warning;
    const key = [kind, title, text].join('|');
    const places = notices.get(key)?.places ?? [];
    // Two road works next to each other would read as the same place twice.
    const known =
      from === null ||
      to === null ||
      places.some((place) => formatRange(place.from, place.to) === formatRange(from, to));
    notices.set(key, { places: known ? places : [...places, { from, to }], warning });
  }
  return [...notices.values()];
};

const WarningRow = ({
  notice: { warning, places },
  place: picked,
  onPlace,
}: {
  readonly notice: Notice;
  readonly place: Stretch | null;
  readonly onPlace: (warning: Warning['kind'], place: Stretch) => void;
}): JSX.Element => {
  const [Icon, background, color] = WARNING_LOOK[warning.kind];
  return (
    <li className="flex items-start gap-3.5 py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background, color }}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">{warning.title}</h3>
        <p className="text-[0.9375rem] text-pretty text-muted">{warning.text}</p>
        {places.length === 0 ? null : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {places.map((place) => (
              <li key={place.from}>
                <button
                  type="button"
                  aria-label={`${warning.title}, ${formatRange(place.from, place.to)}`}
                  aria-pressed={picked?.from === place.from && picked.to === place.to}
                  className="press numbers relative h-8 rounded-full bg-recess px-3 text-[0.875rem] font-bold before:absolute before:-inset-x-0.5 before:-inset-y-1.5 aria-pressed:bg-primary aria-pressed:text-white"
                  onClick={() => {
                    onPlace(warning.kind, place);
                  }}
                >
                  {formatRange(place.from, place.to)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
};

/** First of all, because they can change whether to go at all. Tapping a place shows it. */
export const Warnings = ({
  conditions,
  place,
  onPlace,
}: {
  readonly conditions: Conditions;
  readonly place: Stretch | null;
  readonly onPlace: (warning: Warning['kind'], place: Stretch) => void;
}): JSX.Element | null =>
  conditions.warnings.length === 0 ? null : (
    <section className="card mt-3 px-5 py-1">
      <h2 className="sr-only">Warnings</h2>
      <ul className="divide-y divide-line">
        {noticesOf(conditions.warnings).map((notice) => (
          <WarningRow
            key={`${notice.warning.kind}-${notice.warning.text}`}
            notice={notice}
            place={place}
            onPlace={onPlace}
          />
        ))}
      </ul>
    </section>
  );

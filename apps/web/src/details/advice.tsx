import type { Conditions, PrepareItem, Warning } from '@odo/contract';
import { colors } from '@odo/map-style';
import {
  Car,
  ChevronDown,
  Construction,
  GlassWater,
  Grid3x3,
  Lightbulb,
  Moon,
  OctagonAlert,
  OctagonX,
  Shirt,
  Snowflake,
  Sun,
  Umbrella,
  UmbrellaOff,
  Utensils,
  Wind,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JSX } from 'react';

import type { Stretch } from '#web/lib/along.ts';
import { formatKilometres } from '#web/lib/format.ts';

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
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-primary">
              <Icon className="size-5.5" aria-hidden />
            </span>
            <span className="pt-0.5">
              <span className="block font-bold">{item.title}</span>
              <span className="block text-[15px] font-normal text-muted">{item.text}</span>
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

const WarningRow = ({
  warning,
  onStretch,
}: {
  readonly warning: Warning;
  readonly onStretch: (stretch: Stretch | null) => void;
}): JSX.Element => {
  const [Icon, background, color] = WARNING_LOOK[warning.kind];
  const { from, to } = warning;
  return (
    <li className="flex items-start gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full" style={{ background, color }}>
        <Icon className="size-5.5" aria-hidden />
      </span>
      <span className="pt-0.5">
        <span className="font-bold">{warning.title}</span>{' '}
        {from === null || to === null ? null : (
          <button
            type="button"
            className="numbers rounded text-[13px] text-primary underline decoration-dotted underline-offset-4"
            onClick={() => {
              onStretch({ from, to });
            }}
          >
            ({formatKilometres(from)} - {formatKilometres(to)} km)
          </button>
        )}
        <span className="block text-[15px] font-normal text-muted">{warning.text}</span>
      </span>
    </li>
  );
};

export const Warnings = ({
  conditions,
  onStretch,
}: {
  readonly conditions: Conditions;
  readonly onStretch: (stretch: Stretch | null) => void;
}): JSX.Element | null =>
  conditions.warnings.length === 0 ? null : (
    <details open className="group border-t border-line py-6">
      <summary className="flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
        <h2 className="text-xl font-bold">Warnings</h2>
        <ChevronDown
          className="mr-2.5 size-6 transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <p className="mt-1 text-muted">Some things you might want to keep in mind.</p>
      <ul className="mt-4 space-y-4">
        {conditions.warnings.map((warning) => (
          <WarningRow
            key={`${warning.kind}-${warning.from ?? 'all'}`}
            warning={warning}
            onStretch={onStretch}
          />
        ))}
      </ul>
    </details>
  );

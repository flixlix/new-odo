import type { Conditions, PrepareItem, Warning } from '@odo/contract';
import { colors } from '@odo/map-style';
import {
  Car,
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
import { formatRange } from '#web/lib/format.ts';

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
  stretch,
  onStretch,
}: {
  readonly warning: Warning;
  readonly stretch: Stretch | null;
  readonly onStretch: (stretch: Stretch) => void;
}): JSX.Element => {
  const [Icon, background, color] = WARNING_LOOK[warning.kind];
  const { from, to } = warning;
  const content = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background, color }}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-bold">{warning.title}</span>
          {from === null || to === null ? null : (
            <span className="numbers shrink-0 text-[13px] text-primary">{formatRange(from, to)}</span>
          )}
        </span>
        <span className="block text-[15px] font-normal text-muted">{warning.text}</span>
      </span>
    </>
  );
  const look = 'flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left';
  if (from === null || to === null) {
    return <li className={look}>{content}</li>;
  }
  return (
    <li>
      <button
        type="button"
        aria-pressed={stretch?.from === from && stretch.to === to}
        className={`press ${look} transition-colors duration-150 aria-pressed:bg-tint`}
        onClick={() => {
          onStretch({ from, to });
        }}
      >
        {content}
      </button>
    </li>
  );
};

/** First of all, because they can change whether to go at all. Tapping one shows the place. */
export const Warnings = ({
  conditions,
  stretch,
  onStretch,
}: {
  readonly conditions: Conditions;
  readonly stretch: Stretch | null;
  readonly onStretch: (stretch: Stretch) => void;
}): JSX.Element | null =>
  conditions.warnings.length === 0 ? null : (
    <section className="-mx-3 pb-4">
      <h2 className="sr-only">Warnings</h2>
      <ul>
        {conditions.warnings.map((warning) => (
          <WarningRow
            key={`${warning.kind}-${warning.from ?? 'all'}`}
            warning={warning}
            stretch={stretch}
            onStretch={onStretch}
          />
        ))}
      </ul>
    </section>
  );

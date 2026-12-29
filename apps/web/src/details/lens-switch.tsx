import type { JSX } from 'react';

import { Knob, Steady } from '#web/components/controls.tsx';

import { LENS_LABEL } from './lens.ts';
import type { Lens } from './lens.ts';

/** Changes the one topic that the map and the graph talk about. */
export const LensSwitch = ({
  lenses,
  lens,
  onLens,
}: {
  readonly lenses: readonly Lens[];
  readonly lens: Lens | null;
  readonly onLens: (lens: Lens) => void;
}): JSX.Element => (
  <fieldset className="segments shrink-0 bg-recess [--inset:0.125rem]">
    <legend className="sr-only">Show on the map</legend>
    <Knob at={lens === null ? -1 : lenses.indexOf(lens)} of={lenses.length} />
    {lenses.map((value) => (
      <button
        key={value}
        type="button"
        aria-pressed={value === lens}
        className="h-9 rounded-full px-4 text-[0.9375rem] text-muted transition-colors duration-150 hover:text-ink aria-pressed:font-bold aria-pressed:text-ink"
        onClick={() => {
          onLens(value);
        }}
      >
        <Steady>{LENS_LABEL[value]}</Steady>
      </button>
    ))}
  </fieldset>
);

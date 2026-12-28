import type { Direction } from '@odo/contract';
import type { JSX } from 'react';

const AROUND = [
  ['n', 'North'],
  ['ne', 'North east'],
  ['e', 'East'],
  ['se', 'South east'],
  ['s', 'South'],
  ['sw', 'South west'],
  ['w', 'West'],
  ['nw', 'North west'],
] as const satisfies readonly (readonly [Direction, string])[];

/** Per cent of the width between the middle and a direction. */
const REACH = 39;

const LOOK =
  'absolute grid -translate-1/2 cursor-pointer place-items-center rounded-full transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary has-checked:bg-primary has-checked:font-bold has-checked:text-white';

/** Where to ride to, picked on a compass, with everywhere in the middle. */
export const Compass = ({
  value,
  onChange,
}: {
  readonly value: Direction;
  readonly onChange: (value: Direction) => void;
}): JSX.Element => (
  <fieldset>
    <legend className="mb-2.5 text-[0.9375rem] font-bold">Direction</legend>
    <div className="relative mx-auto size-60 rounded-full bg-white shadow-card">
      <label
        className={`${LOOK} top-1/2 left-1/2 size-22 bg-recess text-center text-[0.9375rem] leading-tight`}
      >
        <input
          type="radio"
          name="direction"
          className="sr-only"
          checked={value === 'any'}
          onChange={() => {
            onChange('any');
          }}
        />
        Any way
      </label>
      {AROUND.map(([direction, name], index) => {
        const angle = (index * Math.PI) / 4;
        return (
          <label
            key={direction}
            className={`${LOOK} size-11 text-[0.9375rem] ${direction.length === 1 ? 'font-bold' : 'text-muted'}`}
            style={{ left: `${50 + Math.sin(angle) * REACH}%`, top: `${50 - Math.cos(angle) * REACH}%` }}
          >
            <input
              type="radio"
              name="direction"
              className="sr-only"
              aria-label={name}
              checked={value === direction}
              onChange={() => {
                onChange(direction);
              }}
            />
            <span aria-hidden>{direction.toUpperCase()}</span>
          </label>
        );
      })}
    </div>
  </fieldset>
);

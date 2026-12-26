import type { Direction, Elevation, RideWishes, Stop, SurfacePreference } from '@odo/contract';
import type { JSX } from 'react';

import { Choices, Segmented, Slider } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { formatDuration } from '#web/lib/format.ts';
import { BIKES } from '#web/lib/options.ts';

const ELEVATIONS: readonly Option<Elevation>[] = [
  { label: 'Flat', value: 'flat' },
  { label: 'Rolling', value: 'rolling' },
  { label: 'Hilly', value: 'hilly' },
  { label: 'Max', value: 'max' },
];

const DIRECTIONS: readonly Option<Direction>[] = [
  { label: 'NW', value: 'nw' },
  { label: 'N', value: 'n' },
  { label: 'NE', value: 'ne' },
  { label: 'W', value: 'w' },
  { label: 'Any', value: 'any' },
  { label: 'E', value: 'e' },
  { label: 'SW', value: 'sw' },
  { label: 'S', value: 's' },
  { label: 'SE', value: 'se' },
];

const SURFACES: readonly Option<SurfacePreference>[] = [
  { label: 'Paved', value: 'paved' },
  { label: 'Mixed', value: 'mixed' },
  { label: 'Unpaved', value: 'unpaved' },
];

const STOPS: readonly Option<Stop>[] = [
  { label: 'No stop', value: 'none' },
  { label: 'Go for a swim', value: 'swim' },
  { label: 'Café', value: 'cafe' },
  { label: 'Viewpoint', value: 'viewpoint' },
  { label: 'Drinking water', value: 'water' },
];

const LENGTHS = [
  { label: 'Time', value: 'duration' },
  { label: 'Distance', value: 'distance' },
] as const;

type WishesProps = { readonly wishes: RideWishes; readonly onChange: (wishes: RideWishes) => void };

const LengthPicker = ({ wishes, onChange }: WishesProps): JSX.Element => {
  const { length } = wishes;
  return (
    <div className="space-y-4">
      <Segmented
        name="length"
        label="Plan by"
        options={LENGTHS}
        value={length.by}
        onChange={(by) => {
          onChange({
            ...wishes,
            length: by === 'distance' ? { by, km: 40 } : { by, minutes: 120 },
          });
        }}
      />
      {length.by === 'distance' ? (
        <Slider
          label="How far?"
          shown={`${length.km} km`}
          min={10}
          max={200}
          step={5}
          value={length.km}
          onChange={(km) => {
            onChange({ ...wishes, length: { by: 'distance', km } });
          }}
        />
      ) : (
        <Slider
          label="How long?"
          shown={formatDuration(length.minutes * 60)}
          min={30}
          max={480}
          step={15}
          value={length.minutes}
          onChange={(minutes) => {
            onChange({ ...wishes, length: { by: 'duration', minutes } });
          }}
        />
      )}
    </div>
  );
};

/** Everything a rider can ask of a route, shared by profiles and custom rides. */
export const WishesForm = ({ wishes, onChange }: WishesProps): JSX.Element => (
  <div className="space-y-6">
    <LengthPicker wishes={wishes} onChange={onChange} />
    <Choices
      name="elevation"
      label="Elevation"
      columns="grid-cols-4"
      options={ELEVATIONS}
      values={[wishes.elevation]}
      onChange={([elevation = 'rolling']) => {
        onChange({ ...wishes, elevation });
      }}
    />
    <Choices
      name="stop"
      label="On the way"
      options={STOPS}
      values={[wishes.stop]}
      onChange={([stop = 'none']) => {
        onChange({ ...wishes, stop });
      }}
    />
    <Choices
      name="surface"
      label="Surface"
      columns="grid-cols-3"
      options={SURFACES}
      values={[wishes.surface]}
      onChange={([surface = 'mixed']) => {
        onChange({ ...wishes, surface });
      }}
    />
    <Choices
      name="direction"
      label="Direction"
      columns="grid-cols-3"
      options={DIRECTIONS}
      values={[wishes.direction]}
      onChange={([direction = 'any']) => {
        onChange({ ...wishes, direction });
      }}
    />
    <Choices
      name="bike"
      label="Bike"
      columns="grid-cols-3"
      options={[{ label: 'My usual', value: 'usual' }, ...BIKES]}
      values={[wishes.bike ?? 'usual']}
      onChange={([bike = 'usual']) => {
        onChange({ ...wishes, bike: bike === 'usual' ? null : bike });
      }}
    />
    <Choices
      name="quiet"
      label="Traffic"
      multiple
      columns="grid-cols-1"
      options={[
        { hint: 'Even if that makes the ride a bit longer', label: 'Prefer quiet roads', value: 'quiet' },
      ]}
      values={wishes.quiet ? ['quiet'] : []}
      onChange={(values) => {
        onChange({ ...wishes, quiet: values.length > 0 });
      }}
    />
  </div>
);

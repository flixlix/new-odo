import type { RideWishes, Stop } from '@odo/contract';
import { useQuery } from '@tanstack/react-query';
import { Coffee, GlassWater, Mountain, Waves } from 'lucide-react';
import type { JSX } from 'react';

import { Compass } from '#web/components/compass.tsx';
import { Chips, Segmented, Slider, Switch } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { RoadSwitch } from '#web/components/road-switch.tsx';
import { formatDuration } from '#web/lib/format.ts';
import { BIKES, ELEVATIONS, SURFACES } from '#web/lib/options.ts';
import { riderQuery } from '#web/lib/queries.ts';
import { averageSpeedOf } from '#web/lib/speed.ts';

const STOPS: readonly Option<Stop>[] = [
  { label: 'No stop', value: 'none' },
  { icon: Waves, label: 'Swim', value: 'swim' },
  { icon: Coffee, label: 'Café', value: 'cafe' },
  { icon: Mountain, label: 'Viewpoint', value: 'viewpoint' },
  { icon: GlassWater, label: 'Drinking water', value: 'water' },
];

const LENGTHS = [
  { label: 'Time', value: 'duration' },
  { label: 'Distance', value: 'distance' },
] as const;

type WishesProps = { readonly wishes: RideWishes; readonly onChange: (wishes: RideWishes) => void };

const within = (value: number, step: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(value / step) * step));

/** The same ride in the other unit, so that switching between time and distance keeps what was chosen. */
const otherWayRound = (length: RideWishes['length'], speed: number): RideWishes['length'] =>
  length.by === 'duration'
    ? { by: 'distance', km: within((length.minutes / 60) * speed, 5, 10, 200) }
    : { by: 'duration', minutes: within((length.km / speed) * 60, 15, 30, 480) };

const LengthPicker = ({ wishes, onChange }: WishesProps): JSX.Element => {
  const { length } = wishes;
  const { data: rider } = useQuery(riderQuery);
  const speed = rider === undefined ? 20 : averageSpeedOf(rider);
  return (
    <div className="space-y-4">
      <Segmented
        name="length"
        label="Plan by"
        hideLabel
        options={LENGTHS}
        value={length.by}
        onChange={(by) => {
          onChange({
            ...wishes,
            length: length.by === by ? length : otherWayRound(length, speed),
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
export const WishesForm = ({ wishes, onChange }: WishesProps): JSX.Element => {
  const { data: rider } = useQuery(riderQuery);
  const isRoadBike = (wishes.bike ?? rider?.bike) === 'road';
  return (
    <div className="space-y-7">
      <LengthPicker wishes={wishes} onChange={onChange} />
      <Segmented
        name="elevation"
        label="Elevation"
        options={ELEVATIONS}
        value={wishes.elevation}
        onChange={(elevation) => {
          onChange({ ...wishes, elevation });
        }}
      />
      <Segmented
        name="surface"
        label="Surface"
        options={SURFACES}
        value={wishes.surface}
        onChange={(surface) => {
          onChange({ ...wishes, surface });
        }}
      />
      <Chips
        name="stop"
        label="On the way"
        options={STOPS}
        values={[wishes.stop]}
        onChange={([stop = 'none']) => {
          onChange({ ...wishes, stop });
        }}
      />
      <Switch
        label="Quiet roads"
        hint="Even if the ride gets a bit longer"
        on={wishes.quiet}
        onChange={(quiet) => {
          onChange({ ...wishes, quiet });
        }}
      />
      <Compass
        value={wishes.direction}
        onChange={(direction) => {
          onChange({ ...wishes, direction });
        }}
      />
      <Chips
        name="bike"
        label="Bike"
        options={[{ label: 'My usual', value: 'usual' }, ...BIKES]}
        values={[wishes.bike ?? 'usual']}
        onChange={([bike = 'usual']) => {
          onChange({ ...wishes, bike: bike === 'usual' ? null : bike });
        }}
      />
      {isRoadBike && wishes.surface !== 'unpaved' ? <RoadSwitch wishes={wishes} onChange={onChange} /> : null}
    </div>
  );
};

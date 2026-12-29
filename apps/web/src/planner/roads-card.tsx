import type { Bike, RideWishes, SurfacePreference } from '@odo/contract';
import { staysOnRoad } from '@odo/engine';
import { SlidersHorizontal } from 'lucide-react';
import type { JSX } from 'react';

import { Chips, Segmented, Switch } from '#web/components/controls.tsx';
import { RoadSwitch } from '#web/components/road-switch.tsx';
import { BIKES, ELEVATIONS, ELEVATION_LABEL, SURFACES } from '#web/lib/options.ts';

import { Fold } from './fold.tsx';

const SURFACE_HINT: Readonly<Record<SurfacePreference, string>> = {
  mixed: 'Tarmac first, and good gravel where it is the nicer way',
  paved: 'Tarmac, and gravel only where there is no other way',
  unpaved: 'Gravel and forest tracks wherever they are not much longer, now and then a narrow path',
};
const nameOf = <Value extends string>(
  options: readonly { readonly label: string; readonly value: Value }[],
  value: Value,
): string => options.find((option) => option.value === value)?.label ?? '';

/** What the roads should be like, for every leg between two points and for the loops that odo finds. */
export const RoadsCard = ({
  wishes,
  bike,
  open,
  onChange,
}: {
  readonly wishes: RideWishes;
  /** The one that is ridden while the ride has no other. */
  readonly bike: Bike;
  readonly open: boolean;
  readonly onChange: (wishes: RideWishes) => void;
}): JSX.Element => {
  const { elevation, quiet, surface } = wishes;
  return (
    <Fold
      icon={SlidersHorizontal}
      title="Surface and roads"
      summary={[
        nameOf(SURFACES, surface),
        ELEVATION_LABEL[elevation].toLowerCase(),
        ...(quiet ? ['quiet roads'] : []),
        ...(staysOnRoad(bike, wishes) ? ['no cycle paths'] : []),
        `${nameOf(BIKES, bike).toLowerCase()} bike`.replace('e-bike bike', 'e-bike'),
      ].join(' · ')}
      open={open}
    >
      <div className="space-y-5">
        <div>
          <Segmented
            name="surface"
            label="Surface"
            options={SURFACES}
            value={surface}
            onChange={(next) => {
              onChange({ ...wishes, surface: next });
            }}
          />
          <p className="mt-2 text-[0.875rem] text-muted">{SURFACE_HINT[surface]}</p>
        </div>
        <Segmented
          name="elevation"
          label="Elevation"
          options={ELEVATIONS}
          value={elevation}
          onChange={(next) => {
            onChange({ ...wishes, elevation: next });
          }}
        />
        <Chips
          name="bike"
          label="Bike"
          options={BIKES}
          values={[bike]}
          onChange={([next = bike]) => {
            onChange({ ...wishes, bike: next });
          }}
        />
        <Switch
          label="Quiet roads"
          hint="Stay away from cars, even if it takes longer"
          on={quiet}
          onChange={(next) => {
            onChange({ ...wishes, quiet: next });
          }}
        />
        {bike === 'road' && surface !== 'unpaved' ? <RoadSwitch wishes={wishes} onChange={onChange} /> : null}
      </div>
    </Fold>
  );
};

import type { RideWishes } from '@odo/contract';
import type { JSX } from 'react';

import { Switch } from './controls.tsx';

/** Only for road bikes. Everyone else never sees it. */
export const RoadSwitch = ({
  wishes,
  onChange,
}: {
  readonly wishes: RideWishes;
  readonly onChange: (wishes: RideWishes) => void;
}): JSX.Element => (
  <Switch
    label="Road over cycle path"
    hint="Cycle paths only where they are compulsory, or there is no good road"
    on={wishes.preferRoad === true}
    onChange={(preferRoad) => {
      onChange({ ...wishes, preferRoad });
    }}
  />
);

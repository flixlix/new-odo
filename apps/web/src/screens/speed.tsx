import { SPEED_RANGE } from '@odo/contract';
import type { JSX } from 'react';

import { Slider } from '#web/components/controls.tsx';
import { averageSpeedOf } from '#web/lib/speed.ts';
import type { SpeedRider } from '#web/lib/speed.ts';

export const SpeedSlider = ({
  rider,
  onChange,
}: {
  readonly rider: SpeedRider;
  readonly onChange: (averageSpeed: number) => void;
}): JSX.Element => (
  <div>
    <Slider
      label="Your average speed"
      shown={`${averageSpeedOf(rider)} km/h`}
      min={SPEED_RANGE.min}
      max={SPEED_RANGE.max}
      step={1}
      value={averageSpeedOf(rider)}
      onChange={onChange}
    />
    <p className="mt-1 text-[0.875rem] text-muted">
      {rider.averageSpeed === null
        ? 'A guess from your rider type and bike. Move it to what your rides usually show.'
        : 'On an ordinary ride. odo adjusts it for hills and surface.'}
    </p>
  </div>
);

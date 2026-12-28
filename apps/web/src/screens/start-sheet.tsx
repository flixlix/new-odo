import type { LatLon, Place } from '@odo/contract';
import type { JSX } from 'react';

import { Sheet } from '#web/components/sheet.tsx';

import { PlaceFinder } from './place-picker.tsx';

/** Asks where to start, for a rider without a home or for a day somewhere else. */
export const StartSheet = ({
  open,
  near,
  onClose,
  onPick,
}: {
  readonly open: boolean;
  readonly near: LatLon | null;
  readonly onClose: () => void;
  readonly onPick: (place: Place) => void;
}): JSX.Element => (
  <Sheet title="Where do you start?" open={open} onClose={onClose}>
    <PlaceFinder near={near} hereLabel="Current location" onPick={onPick} />
  </Sheet>
);

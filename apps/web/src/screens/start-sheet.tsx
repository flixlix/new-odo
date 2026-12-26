import type { LatLon, Place } from '@odo/contract';
import { LocateFixed } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { currentPosition } from '#web/lib/position.ts';

import { PlaceSearch } from './place-search.tsx';

/** Asks where to start when the rider has not set a home yet. */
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
}): JSX.Element => {
  const [problem, setProblem] = useState<string | null>(null);
  const locate = async (): Promise<void> => {
    try {
      onPick({ ...(await currentPosition()), label: 'Current location' });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'odo could not find your location.');
    }
  };
  return (
    <Sheet title="Where do you start?" open={open} onClose={onClose}>
      <div className="space-y-4">
        <Button
          tone="quiet"
          onClick={() => {
            void locate();
          }}
        >
          <LocateFixed className="size-5" aria-hidden /> Use my location
        </Button>
        {problem === null ? null : <Problem>{problem}</Problem>}
        <PlaceSearch near={near} onPick={onPick} />
      </div>
    </Sheet>
  );
};

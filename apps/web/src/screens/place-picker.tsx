import type { LatLon, Place } from '@odo/contract';
import { LocateFixed, MapPin } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem, TextButton } from '#web/components/controls.tsx';
import { placeParts } from '#web/lib/places.ts';
import { currentPosition } from '#web/lib/position.ts';

import { PlaceName, PlaceSearch } from './place-search.tsx';

/** Finds a place by its name, or takes the one where the rider is. */
export const PlaceFinder = ({
  near,
  hereLabel,
  onPick,
}: {
  readonly near: LatLon | null;
  /** What the rider's own position is called once it is picked. */
  readonly hereLabel: string;
  readonly onPick: (place: Place) => void;
}): JSX.Element => {
  const [problem, setProblem] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const locate = async (): Promise<void> => {
    setLocating(true);
    setProblem(null);
    try {
      onPick({ ...(await currentPosition()), label: hereLabel });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'odo could not find your location.');
    }
    setLocating(false);
  };
  return (
    <div className="space-y-3">
      <PlaceSearch near={near} onPick={onPick} />
      <Button
        tone="quiet"
        busy={locating}
        onClick={() => {
          void locate();
        }}
      >
        {locating ? null : <LocateFixed className="size-5" aria-hidden />} Use my location
      </Button>
      {problem === null ? null : <Problem>{problem}</Problem>}
    </div>
  );
};

/** Shows the chosen place, and the search only to those who want another one. */
export const PlacePicker = ({
  place,
  hereLabel,
  onPick,
}: {
  readonly place: Place | null;
  readonly hereLabel: string;
  readonly onPick: (place: Place) => void;
}): JSX.Element => {
  const [changing, setChanging] = useState(false);
  if (place === null || changing) {
    return (
      <div className="space-y-1">
        <PlaceFinder
          near={place}
          hereLabel={hereLabel}
          onPick={(next) => {
            setChanging(false);
            onPick(next);
          }}
        />
        {place === null ? null : (
          <TextButton
            onClick={() => {
              setChanging(false);
            }}
          >
            Keep {placeParts(place.label).name}
          </TextButton>
        )}
      </div>
    );
  }
  return (
    <div className="card flex min-h-15 items-center gap-3 rounded-[1.25rem]! pr-1.5 pl-4">
      <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
      <PlaceName label={place.label} />
      <button
        type="button"
        className="press min-h-11 rounded-full px-3.5 font-bold text-primary"
        onClick={() => {
          setChanging(true);
        }}
      >
        Change
      </button>
    </div>
  );
};

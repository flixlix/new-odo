import type { LatLon, Place } from '@odo/contract';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import type { JSX } from 'react';

import { Field, Problem } from '#web/components/controls.tsx';
import { placesQuery } from '#web/lib/queries.ts';

/** Waits for a pause in typing before asking the search service. */
const useSettled = (value: string): string => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [value]);
  return useDeferredValue(settled);
};

export const PlaceSearch = ({
  near,
  label = 'Search for a place or address',
  onPick,
}: {
  readonly near: LatLon | null;
  readonly label?: string;
  readonly onPick: (place: Place) => void;
}): JSX.Element => {
  const [text, setText] = useState('');
  const settled = useSettled(text);
  const { data: places, error } = useQuery(placesQuery(settled, near));
  return (
    <div>
      <Field
        label={label}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder="Street, village or station"
        value={text}
        onChange={(event) => {
          setText(event.currentTarget.value);
        }}
      />
      {error === null ? null : (
        <div className="mt-3">
          <Problem>{error.message}</Problem>
        </div>
      )}
      <ul
        className="card mt-2 divide-y divide-line overflow-hidden rounded-[1.25rem]! empty:hidden"
        aria-label="Places"
      >
        {(places ?? []).map((place) => (
          <li key={`${place.label}-${place.lat}`}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-tint"
              onClick={() => {
                onPick(place);
                setText('');
              }}
            >
              <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 truncate">{place.label}</span>
            </button>
          </li>
        ))}
        {places?.length === 0 ? <li className="px-4 py-3 text-muted">Nothing found.</li> : null}
      </ul>
    </div>
  );
};

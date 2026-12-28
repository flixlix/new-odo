import type { LatLon, Place } from '@odo/contract';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import type { JSX } from 'react';

import { Field, Problem, Spinner } from '#web/components/controls.tsx';
import { placeParts } from '#web/lib/places.ts';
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

/** A place on two lines, because places of the same name only differ in the second one. */
export const PlaceName = ({ label }: { readonly label: string }): JSX.Element => {
  const { name, area } = placeParts(label);
  return (
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate font-bold">{name}</span>
      {area === '' ? null : <span className="mt-0.5 block truncate text-[0.875rem] text-muted">{area}</span>}
    </span>
  );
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
  const query = placesQuery(settled, near);
  // The last answer stays until the next one is there, so that the list does not flicker while typing.
  const { data, error, isFetching } = useQuery({ ...query, placeholderData: keepPreviousData });
  const places = query.enabled === true ? data : undefined;
  const pick = (place: Place): void => {
    onPick(place);
    setText('');
  };
  return (
    <div>
      <div className="relative">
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
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              // Enter means the best match here, and not the form around this field.
              event.preventDefault();
              const [best] = places ?? [];
              if (best !== undefined && !isFetching && settled === text) {
                pick(best);
              }
            }
          }}
        />
        {isFetching ? (
          <span className="pointer-events-none absolute right-11 bottom-4 text-primary">
            <Spinner />
          </span>
        ) : null}
      </div>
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
          <li key={place.label}>
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-canvas active:bg-tint"
              onClick={() => {
                pick(place);
              }}
            >
              <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
              <PlaceName label={place.label} />
            </button>
          </li>
        ))}
        {places?.length === 0 ? (
          <li className="px-4 py-3 text-muted">Nothing found. Try the village or a street nearby.</li>
        ) : null}
      </ul>
    </div>
  );
};

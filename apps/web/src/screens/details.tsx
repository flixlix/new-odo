import type { Conditions, Route } from '@odo/contract';
import { useEffect, useEffectEvent, useMemo } from 'react';
import type { JSX } from 'react';

import { Problem, Spinner } from '#web/components/controls.tsx';
import { Prepare, Warnings } from '#web/details/advice.tsx';
import { Climbs } from '#web/details/climbs.tsx';
import { Composition } from '#web/details/composition.tsx';
import { topicsOf } from '#web/details/lens.ts';
import { Stats } from '#web/details/stats.tsx';
import type { Focus } from '#web/details/use-focus.ts';
import type { Reading } from '#web/details/use-reading.ts';
import { Weather } from '#web/details/weather.tsx';
import { WindHours } from '#web/details/wind.tsx';

type DetailsProps = {
  readonly route: Route;
  readonly conditions: Conditions | undefined;
  readonly problem: Error | null;
  readonly focus: Focus;
  readonly reading: Reading;
  readonly className: string;
};

/** Everything to know before setting out, the most important first. */
export const Details = ({
  route,
  conditions,
  problem,
  focus,
  reading,
  className,
}: DetailsProps): JSX.Element => {
  const open = useEffectEvent(reading.onOpen);
  useEffect(() => {
    open();
  }, []);
  const forecast = conditions?.forecast ?? null;
  const topics = useMemo(() => topicsOf(route, forecast?.windEffect ?? []), [route, forecast]);
  const chosen: Focus = {
    ...focus,
    toggleKind: (lens, kind) => {
      reading.hush();
      focus.toggleKind(lens, kind);
    },
  };
  return (
    <div
      ref={reading.page}
      className={`relative overflow-y-auto overscroll-contain px-5 ${className}`}
      onScroll={reading.onScroll}
    >
      <h2 className="sr-only">Details</h2>
      <Stats route={route} />
      {conditions === undefined ? null : (
        <Warnings conditions={conditions} stretch={focus.stretch} onStretch={focus.toggleStretch} />
      )}
      <Climbs route={route} focus={focus} />
      <Composition
        lens="surface"
        text={route.texts.terrain}
        entries={topics.surface.entries}
        focus={chosen}
      />
      <Composition lens="roads" text={route.texts.roads} entries={topics.roads.entries} focus={chosen} />
      {forecast === null ? null : (
        <Composition lens="wind" text={forecast.windText} entries={topics.wind.entries} focus={chosen}>
          <WindHours hours={forecast.wind} />
        </Composition>
      )}
      {conditions === undefined ? (
        <div className="grid place-items-center border-t border-line py-10 text-primary">
          {problem === null ? <Spinner /> : <Problem>{problem.message}</Problem>}
        </div>
      ) : (
        <>
          <Weather conditions={conditions} />
          <Prepare conditions={conditions} />
        </>
      )}
    </div>
  );
};

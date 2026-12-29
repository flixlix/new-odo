import type { Conditions, RideLight, Route } from '@odo/contract';
import type { Surroundings } from '@odo/engine';
import { describeCalm, describeScenery } from '@odo/engine';
import { useEffect, useEffectEvent, useMemo } from 'react';
import type { JSX } from 'react';

import { Button, Problem, Spinner } from '#web/components/controls.tsx';
import { PlannedStop, Prepare, Warnings } from '#web/details/advice.tsx';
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
  /** `undefined` while odo looks, `null` where it cannot tell. */
  readonly light: RideLight | null | undefined;
  readonly problem: Error | null;
  readonly onRetry: () => void;
  readonly focus: Focus;
  readonly reading: Reading;
  /** What there is to see, and how much traffic. Only the editor knows. */
  readonly around?: Surroundings;
  readonly className: string;
};

/** Everything to know before setting out, the most important first. */
export const Details = ({
  route,
  conditions,
  light,
  problem,
  onRetry,
  focus,
  reading,
  around,
  className,
}: DetailsProps): JSX.Element => {
  const open = useEffectEvent(reading.onOpen);
  useEffect(() => {
    open();
  }, []);
  const forecast = conditions?.forecast ?? null;
  const topics = useMemo(
    () => topicsOf(route, forecast?.windEffect ?? [], around, light),
    [route, forecast, around, light],
  );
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
      className={`relative overflow-y-auto overscroll-contain ${className}`}
      onScroll={reading.onScroll}
    >
      <h2 className="sr-only">Details</h2>
      <Stats route={route} />
      {conditions === undefined ? null : (
        <Warnings conditions={conditions} place={focus.place} onPlace={focus.togglePlace} />
      )}
      <PlannedStop route={route} />
      <Climbs route={route} focus={focus} />
      <Composition
        lens="surface"
        text={route.texts.terrain}
        entries={topics.surface.entries}
        focus={chosen}
      />
      <Composition lens="roads" text={route.texts.roads} entries={topics.roads.entries} focus={chosen} />
      {around === undefined ? null : (
        <>
          <Composition
            lens="traffic"
            text={describeCalm(around)}
            entries={topics.traffic.entries}
            focus={chosen}
          />
          <Composition
            lens="scenery"
            text={describeScenery(around)}
            entries={topics.scenery.entries}
            focus={chosen}
          />
        </>
      )}
      {forecast === null ? null : (
        <Composition lens="wind" text={forecast.windText} entries={topics.wind.entries} focus={chosen}>
          <WindHours hours={forecast.wind} />
        </Composition>
      )}
      {light === null ? null : (
        <Composition
          lens="shade"
          text={light?.text ?? 'Looking for trees, houses and hills along the way.'}
          entries={topics.shade.entries}
          focus={chosen}
        />
      )}
      {conditions === undefined ? (
        <div className="card mt-3 grid min-h-32 place-items-center p-5 text-primary">
          {problem === null ? (
            <Spinner />
          ) : (
            <div className="w-full space-y-3">
              <Problem>{problem.message}</Problem>
              <Button tone="quiet" onClick={onRetry}>
                Try again
              </Button>
            </div>
          )}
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

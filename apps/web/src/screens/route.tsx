import type { Conditions, RideLight, Route, WindEffect } from '@odo/contract';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';

import { Knob, Spinner, Steady } from '#web/components/controls.tsx';
import { LENS_LABEL } from '#web/details/lens.ts';
import type { Lens } from '#web/details/lens.ts';
import { RideCard } from '#web/details/ride-card.tsx';
import { useFocus } from '#web/details/use-focus.ts';
import type { Focus } from '#web/details/use-focus.ts';
import { useReading } from '#web/details/use-reading.ts';
import { conditionsQuery, lightQuery, routeQuery, useUpdateRoute } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { useRideThrough } from '#web/lib/use-ride-through.ts';
import { useTitle } from '#web/lib/use-title.ts';
import { startingFrom } from '#web/lib/when.ts';

import { Details } from './details.tsx';
import { Lost } from './lost.tsx';
import { PreviewCards, PreviewList } from './preview.tsx';
import { DeskActions, DeskViews, RouteBar } from './route-bar.tsx';
import type { View } from './route-bar.tsx';
import { RouteHeader } from './route-header.tsx';

const NO_WIND: readonly WindEffect[] = [];

type LayoutProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly view: View;
  readonly startTime: string;
  readonly onStartTime: (time: string) => void;
};

type Ride = {
  readonly focus: Focus;
  readonly conditions: Conditions | undefined;
  readonly problem: Error | null;
  readonly retry: () => void;
  readonly wind: readonly WindEffect[];
  /** `undefined` while odo looks, `null` where it cannot tell. */
  readonly light: RideLight | null | undefined;
  readonly playing: boolean;
  readonly chase: boolean;
  readonly play: () => void;
  readonly stop: () => void;
  readonly show: (view: View) => void;
};

/** One state for the map, the graph and the text, whatever the size of the screen. */
const useRide = ({ route, source, view, startTime }: LayoutProps): Ride => {
  const focus = useFocus(route);
  const { point, reset, cursor, section } = focus;
  const {
    data: conditions,
    error: problem,
    isFetching,
    refetch,
  } = useQuery(conditionsQuery(source, startTime));
  const { data: light, isError: noLight } = useQuery(lightQuery(source, startTime));
  const navigate = useNavigate();
  const steps = useMemo(() => route.sections.map(({ from }) => from), [route]);
  const { playing, flowing, play, stop } = useRideThrough({
    at: cursor ?? (view === 'preview' ? (steps[section] ?? 0) : 0),
    distance: route.distance,
    onEnd: reset,
    onMove: point,
    steps,
  });
  const [seen, setSeen] = useState(view);
  if (seen !== view) {
    // Details and Preview ask different questions, so neither starts with the answers of the other.
    setSeen(view);
    reset();
    if (view === 'details') {
      stop();
    }
  }
  const show = useCallback(
    (next: View) => {
      void navigate({ replace: true, search: (previous) => ({ ...previous, view: next }), to: '.' });
    },
    [navigate],
  );
  return {
    chase: flowing,
    conditions,
    focus,
    light: noLight ? null : light,
    play: () => {
      show('preview');
      play();
    },
    playing,
    // While odo asks again, the old answer would only look like another failure.
    problem: isFetching ? null : problem,
    retry: () => {
      void refetch();
    },
    show,
    stop,
    wind: conditions?.forecast?.windEffect ?? NO_WIND,
  };
};

const PhoneLayout = (props: LayoutProps): JSX.Element => {
  const { route, source, view, startTime, onStartTime } = props;
  const { focus, conditions, problem, retry, wind, light, playing, chase, play, stop } = useRide(props);
  const reading = useReading(focus.read);
  const preview = view === 'preview';
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
      <RideCard
        route={route}
        wind={wind}
        light={light ?? null}
        startTime={startTime}
        focus={focus}
        preview={preview}
        playing={playing}
        chase={chase}
        onPlay={play}
        onStop={stop}
        desk={false}
        className={`mx-3 overflow-hidden rounded-3xl bg-white shadow-card ${preview ? 'min-h-0 flex-1' : 'shrink-0'}`}
        mapClass={
          preview
            ? 'min-h-0 flex-1'
            : 'h-[10.625rem] shrink-0 [@media(min-height:700px)]:h-54 [@media(min-height:800px)]:h-64'
        }
      />
      {preview ? (
        <PreviewCards
          route={route}
          source={source}
          conditions={conditions}
          startTime={startTime}
          focus={focus}
          onStop={stop}
        />
      ) : (
        <Details
          route={route}
          conditions={conditions}
          light={light}
          problem={problem}
          onRetry={retry}
          focus={focus}
          reading={reading}
          className="min-h-0 flex-1 fade-top px-3 pt-3 pb-28"
        />
      )}
      <RouteBar route={route} view={view} own={source.kind === 'own'} />
    </main>
  );
};

/** The controls that handle these keys themselves. */
const OWN_KEYS = 'input, select, textarea, [role="dialog"], [popover]';

/** Arrows move along the ride, space plays it unless a button was reached by keyboard, Escape goes back to all of it. */
const useKeys = (distance: number, { focus, playing, play, stop }: Ride): void => {
  /** Whether the focus came by keyboard. After a click it merely stayed behind on the button. */
  const tabbed = useRef(false);
  useEffect(() => {
    const click = (): void => {
      tabbed.current = false;
    };
    const press = (event: KeyboardEvent): void => {
      tabbed.current ||= event.key === 'Tab';
      const target = event.target instanceof Element ? event.target : document.body;
      if (event.key === 'Escape' && target.closest('[role="dialog"], [popover]') === null) {
        stop();
        focus.reset();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest(OWN_KEYS) !== null) {
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        stop();
        const step = (event.key === 'ArrowRight' ? 1 : -1) * (distance / 100);
        focus.point(Math.max(0, Math.min(distance, (focus.cursor ?? 0) + step)));
      } else if (event.key === ' ' && !(tabbed.current && target.closest('button, a') !== null)) {
        event.preventDefault();
        (playing ? stop : play)();
      }
    };
    globalThis.addEventListener('pointerdown', click);
    globalThis.addEventListener('keydown', press);
    return () => {
      globalThis.removeEventListener('pointerdown', click);
      globalThis.removeEventListener('keydown', press);
    };
  }, [distance, focus, playing, play, stop]);
};

const LensSwitch = ({
  lenses,
  lens,
  onLens,
}: {
  readonly lenses: readonly Lens[];
  readonly lens: Lens | null;
  readonly onLens: (lens: Lens) => void;
}): JSX.Element => (
  <fieldset className="segments shrink-0 bg-recess [--inset:0.125rem]">
    <legend className="sr-only">Show on the map</legend>
    <Knob at={lens === null ? -1 : lenses.indexOf(lens)} of={lenses.length} />
    {lenses.map((value) => (
      <button
        key={value}
        type="button"
        aria-pressed={value === lens}
        className="h-9 rounded-full px-4 text-[0.9375rem] text-muted transition-colors duration-150 hover:text-ink aria-pressed:font-bold aria-pressed:text-ink"
        onClick={() => {
          onLens(value);
        }}
      >
        <Steady>{LENS_LABEL[value]}</Steady>
      </button>
    ))}
  </fieldset>
);

/** The text on the left, and the map with the heights on all the rest. */
const DeskLayout = (props: LayoutProps): JSX.Element => {
  const { route, source, view, startTime, onStartTime } = props;
  const ride = useRide(props);
  const { focus, conditions, problem, retry, wind, light, playing, chase, play, stop, show } = ride;
  const reading = useReading(focus.read);
  const preview = view === 'preview';
  useKeys(route.distance, ride);
  return (
    <main className="grid h-dvh grid-cols-[26.25rem_minmax(0,1fr)] [@media(min-width:1800px)]:grid-cols-[32.5rem_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
        <DeskViews view={view} />
        {preview ? (
          <PreviewList
            route={route}
            source={source}
            conditions={conditions}
            startTime={startTime}
            focus={focus}
            onStop={stop}
            className="min-h-0 flex-1 fade-ends"
          />
        ) : (
          <Details
            route={route}
            conditions={conditions}
            light={light}
            problem={problem}
            onRetry={retry}
            focus={focus}
            reading={reading}
            className="min-h-0 flex-1 fade-ends px-5 pt-3 pb-6"
          />
        )}
        <DeskActions route={route} source={source} />
      </div>
      <RideCard
        route={route}
        wind={wind}
        light={light ?? null}
        startTime={startTime}
        focus={focus}
        preview={preview}
        playing={playing}
        chase={chase}
        onPlay={play}
        onStop={stop}
        desk
        className="min-h-0 bg-white"
        mapClass="min-h-0 flex-1 border-b border-line"
        switcher={
          <LensSwitch
            lenses={[
              'climbs',
              'surface',
              'roads',
              ...(wind.length > 0 ? ['wind' as const] : []),
              ...(light === null || light === undefined ? [] : ['shade' as const]),
            ]}
            lens={preview ? null : focus.lens}
            onLens={(lens) => {
              show('details');
              focus.showLens(lens);
              reading.scrollTo(lens);
            }}
          />
        }
      />
    </main>
  );
};

export const RouteScreen = ({
  source,
  view,
}: {
  readonly source: RouteSource;
  readonly view: View;
}): JSX.Element => {
  const desk = useDesk();
  const { data: route, error } = useQuery(routeQuery(source));
  const update = useUpdateRoute(source.id);
  const [visitorTime, setVisitorTime] = useState<string | null>(null);
  const [opened] = useState(() => new Date());
  useTitle(route?.name ?? null);
  if (route === undefined) {
    return error === null ? (
      <main className="grid h-dvh place-items-center p-6 text-primary">
        <Spinner />
      </main>
    ) : (
      <Lost reason={error.message} />
    );
  }
  const Layout = desk ? DeskLayout : PhoneLayout;
  return (
    <Layout
      route={route}
      source={source}
      view={view}
      startTime={visitorTime ?? startingFrom(route.startTime, opened)}
      onStartTime={(startTime) => {
        if (source.kind === 'own') {
          update.mutate({ startTime });
        } else {
          setVisitorTime(startTime);
        }
      }}
    />
  );
};

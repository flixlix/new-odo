import type { Bike, LatLon, Rider, RideWishes, Route, TrackPoint } from '@odo/contract';
import { pointAt, riderModel, sliceTrack, staysOnRoad, toLatLon, toLine } from '@odo/engine';
import type { Taste } from '@odo/engine';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import type { MapLine } from '#web/components/map-canvas.ts';
import { topicsOf } from '#web/details/lens.ts';
import type { Topics } from '#web/details/lens.ts';
import { useFocus } from '#web/details/use-focus.ts';
import type { Focus } from '#web/details/use-focus.ts';
import { usePicked } from '#web/details/use-picked.ts';
import { ApiFailureError } from '#web/lib/api.ts';
import { toOffsetTime } from '#web/lib/format.ts';
import { outlined, painted } from '#web/lib/route-lines.ts';
import { startingFrom } from '#web/lib/when.ts';

import type { FoundLoop } from './auto.ts';
import { readGpx } from './gpx-file.ts';
import type { Routing } from './legs.ts';
import { lengthOf, planFromLine, planFromLoop, planFromRoute } from './lines.ts';
import type { Preferences } from './loop-card.tsx';
import { spotsAlong } from './on-the-way.ts';
import type { Service, Spot } from './on-the-way.ts';
import { EMPTY, addPoint } from './plan.ts';
import type { LegMode, Plan } from './plan.ts';
import { useDrawing } from './use-drawing.ts';
import type { Drawing } from './use-drawing.ts';
import { useEditor } from './use-editor.ts';
import type { Editor } from './use-editor.ts';
import { useLoops } from './use-loops.ts';
import { useWeather } from './use-weather.ts';
import type { RideWeather } from './use-weather.ts';
import { costingFor, findHeights, followLine } from './valhalla.ts';
import type { LegLine } from './valhalla.ts';

/** What riders in our survey wanted most: something to see, and no cars. The wind is why anyone draws a loop. */
const USUAL: readonly Taste[] = ['wind', 'scenery'];

const usualPreferences = (rider: Rider, route: Route | undefined): Preferences => {
  const wishes: RideWishes = route?.wishes ?? {
    bike: null,
    direction: 'any',
    elevation: rider.avoid.includes('climbs') ? 'flat' : 'rolling',
    length: { by: 'distance', km: 40 },
    quiet: true,
    stop: 'none',
    surface: rider.avoid.includes('gravel') ? 'paved' : 'mixed',
  };
  const km = Math.max(10, Math.min(200, Math.round((route?.distance ?? 40_000) / 5000) * 5));
  return {
    tastes: USUAL,
    wishes: { ...wishes, length: { by: 'distance', km }, stop: 'none' },
  };
};

const NOTHING = { climbs: [], distance: 0, sections: [] };
const NO_SPOTS: readonly Spot[] = [];

/** Drawings differ from the roads by this share at most, or the roads are not those that were ridden. */
const ALIKE = 0.03;

/** The roads under a file where they are clear, and otherwise the file as it is. */
const openFile = async (file: File): Promise<{ readonly line: LegLine; readonly name: string | null }> => {
  const gpx = readGpx(await file.text());
  if (gpx === null) {
    throw new ApiFailureError('invalid', 'There is no track in this file. odo reads GPX.');
  }
  const length = lengthOf(gpx.line);
  const matched = await followLine(gpx.line).catch(() => null);
  return matched !== null && Math.abs(lengthOf(matched.points) / length - 1) <= ALIKE
    ? { line: matched, name: gpx.name }
    : { line: { junctions: [], points: await findHeights(gpx.line) }, name: gpx.name };
};

const trackOf = (line: LegLine): readonly TrackPoint[] => toLine({ ...line, ways: [] }).track;

type Shown = {
  readonly topics: Topics | null;
  readonly lines: readonly MapLine[];
  readonly waiting: readonly (readonly LatLon[])[];
  readonly cursor: LatLon | null;
  readonly windFrom: (at: number) => number | null;
};

/** What the map shows of all this. */
const useShown = (
  { points }: Plan,
  { current, drawn, lines }: Drawing,
  weather: RideWeather | null,
  focus: Focus,
): Shown => {
  const forecast = weather?.conditions?.forecast ?? null;
  const topics = useMemo(
    () =>
      topicsOf(
        drawn?.route ?? { ...NOTHING, roads: [], terrain: [] },
        forecast?.windEffect ?? [],
        drawn?.around,
      ),
    [drawn, forecast],
  );
  const paints = usePicked(drawn?.route ?? NOTHING, topics, focus);
  const track = drawn?.route.track;
  const shown = useMemo(
    () =>
      current && track !== undefined
        ? painted(track, paints)
        : lines.flatMap((line) => (line === undefined ? [] : outlined(trackOf(line), '#ffffff'))),
    [current, track, paints, lines],
  );
  const waiting = useMemo(
    () =>
      lines.flatMap((line, index) => {
        const [from, to] = [points[index], points[index + 1]];
        return line !== undefined || from === undefined || to === undefined ? [] : [[from, to]];
      }),
    [lines, points],
  );
  const { cursor } = focus;
  return {
    cursor: useMemo(
      () => (cursor === null || track === undefined || !current ? null : toLatLon(pointAt(track, cursor))),
      [cursor, track, current],
    ),
    lines: shown,
    topics: drawn === null ? null : topics,
    waiting,
    windFrom: (at) => {
      const hours = forecast?.wind ?? [];
      const time =
        weather === null ? 0 : weather.moving.start + (weather.moving.clock?.secondsAt(at) ?? 0) * 1000;
      const [hour] = hours.toSorted(
        (a, b) => Math.abs(Date.parse(a.time) - time) - Math.abs(Date.parse(b.time) - time),
      );
      return hour?.from ?? null;
    },
  };
};

type Files = {
  readonly open: (file: File) => void;
  readonly opening: boolean;
  readonly problem: Error | null;
};

type Loops = {
  readonly found: readonly FoundLoop[];
  readonly chosen: number;
  readonly busy: boolean;
  readonly problem: Error | null;
  readonly find: (again: boolean) => void;
  readonly choose: (index: number) => void;
};

export type PlannerState = {
  readonly editor: Editor;
  readonly drawing: Drawing;
  readonly weather: RideWeather | null;
  readonly focus: Focus;
  readonly shown: Shown;
  /** What the ride is ridden on. */
  readonly bike: Bike;
  readonly preferences: Preferences;
  readonly setPreferences: (preferences: Preferences) => void;
  readonly startTime: string;
  readonly setStartTime: (time: string) => void;
  readonly name: string;
  readonly setName: (name: string) => void;
  readonly mode: LegMode;
  readonly setMode: (mode: LegMode) => void;
  readonly services: readonly Service[];
  /** Services that were looked for and not found. */
  readonly missing: readonly Service[];
  readonly toggleService: (service: Service) => void;
  readonly spots: readonly Spot[];
  readonly frame: readonly TrackPoint[] | null;
  /** Moves the map to a part of the world. */
  readonly show: (track: readonly TrackPoint[]) => void;
  readonly files: Files;
  readonly loops: Loops;
  /** The point that was clicked, by its place in the plan. */
  readonly chosen: number | null;
  readonly choose: (index: number | null) => void;
};

const useSpots = (
  drawing: Drawing,
): Pick<PlannerState, 'missing' | 'services' | 'spots' | 'toggleService'> => {
  const [services, setServices] = useState<readonly Service[]>([]);
  const route = drawing.current ? drawing.drawn?.route : undefined;
  const { data = NO_SPOTS, isSuccess } = useQuery({
    enabled: services.length > 0 && route !== undefined,
    placeholderData: (before) => before,
    queryFn: async () => spotsAlong(route?.track ?? []),
    queryKey: ['planner', 'spots', route?.start, route?.distance],
    staleTime: Number.POSITIVE_INFINITY,
  });
  return {
    missing: isSuccess ? services.filter((one) => data.every(({ service }) => service !== one)) : [],
    services,
    spots: useMemo(() => data.filter(({ service }) => services.includes(service)), [data, services]),
    toggleService: (service) => {
      setServices(
        services.includes(service) ? services.filter((one) => one !== service) : [...services, service],
      );
    },
  };
};

/** Everything that the editor knows and does, for the panel and the map alike. */
export const usePlanner = (rider: Rider, route: Route | undefined): PlannerState => {
  const editor = useEditor(() => {
    if (route !== undefined) {
      return planFromRoute(route);
    }
    return rider.home === null ? EMPTY : addPoint(EMPTY, rider.home, 'road');
  });
  const [preferences, setPreferences] = useState(() => usualPreferences(rider, route));
  const [startTime, setStartTime] = useState(() =>
    route === undefined ? toOffsetTime(new Date()) : startingFrom(route.startTime),
  );
  const [name, setName] = useState(route?.name ?? '');
  const [mode, setMode] = useState<LegMode>('road');
  const [view, setView] = useState<readonly TrackPoint[] | null>(route?.track ?? null);
  const { bike, elevation, preferRoad, quiet, surface } = preferences.wishes;
  const model = useMemo(() => riderModel(rider, bike), [rider, bike]);
  const costing = useMemo(
    (): Routing =>
      staysOnRoad(model.bike, { preferRoad, surface })
        ? { onRoad: true, quiet }
        : costingFor(model.bike, { elevation, quiet, surface }),
    [model, elevation, preferRoad, quiet, surface],
  );
  const drawing = useDrawing(editor.plan, costing, { rider: model, startTime });
  const { drawn } = drawing;
  const weather = useWeather(drawn, startTime, model);
  const focus = useFocus(drawn?.route ?? NOTHING);
  const loops = useLoops();
  const [chosen, setChosen] = useState<number | null>(null);
  const [picked, setPicked] = useState({ index: 0, seed: 1 });
  const take = (loop: FoundLoop | undefined, before: Plan): void => {
    if (loop !== undefined) {
      editor.change(() => planFromLoop(loop, before));
      setView(loop.track);
    }
  };
  const files = useMutation({
    mutationFn: openFile,
    onSuccess: ({ line, name: title }) => {
      editor.change(() => planFromLine(line));
      setView(trackOf(line));
      setName((before) => (before === '' ? (title ?? '') : before));
    },
  });
  const { stretch } = focus;
  const track = drawn?.route.track;
  const frame = useMemo(
    () => (stretch === null || track === undefined ? view : sliceTrack(track, stretch.from, stretch.to)),
    [stretch, track, view],
  );
  return {
    ...useSpots(drawing),
    bike: model.bike,
    choose: setChosen,
    chosen,
    drawing,
    editor,
    files: { open: files.mutate, opening: files.isPending, problem: files.error },
    focus,
    frame,
    loops: {
      busy: loops.isPending,
      choose: (index) => {
        setPicked({ ...picked, index });
        take(loops.data?.loops[index], loops.data?.before ?? EMPTY);
      },
      chosen: picked.index,
      find: (again) => {
        const seed = again ? picked.seed + 1 : picked.seed;
        loops.mutate(
          {
            costing,
            plan: editor.plan,
            rider: model,
            seed,
            startTime,
            ...preferences,
            tastes: quiet ? [...preferences.tastes, 'quiet'] : preferences.tastes,
          },
          {
            onSuccess: ({ before, loops: [best] }) => {
              setPicked({ index: 0, seed });
              take(best, before);
            },
          },
        );
      },
      found: loops.data?.loops ?? [],
      problem: loops.error,
    },
    mode,
    name,
    preferences,
    setMode,
    setName,
    setPreferences,
    setStartTime,
    show: setView,
    shown: useShown(editor.plan, drawing, weather, focus),
    startTime,
    weather,
  };
};

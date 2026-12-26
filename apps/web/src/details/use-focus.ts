import type { Route } from '@odo/contract';
import { useCallback, useMemo, useState } from 'react';

import type { Stretch } from '#web/lib/along.ts';

import type { Lens, PaintKind } from './lens.ts';

/** Metres to show on both sides of a climb. */
const AROUND = 300;

type State = {
  readonly lens: Lens;
  /** The kind to point out. The others turn white. */
  readonly kind: PaintKind | null;
  /** The climb to point out, by its place in the list. */
  readonly climb: number | null;
  /** The part that the map and the graph have zoomed to. */
  readonly stretch: Stretch | null;
  readonly cursor: number | null;
  /** The section of the preview being looked at. */
  readonly section: number;
};

const START: State = { climb: null, cursor: null, kind: null, lens: 'climbs', section: 0, stretch: null };

type Actions = {
  /** Changes the topic, but not the camera: reading on should not move the map. */
  readonly read: (lens: Lens) => void;
  readonly showLens: (lens: Lens) => void;
  readonly toggleKind: (lens: Lens, kind: PaintKind) => void;
  readonly toggleClimb: (index: number) => void;
  readonly toggleStretch: (stretch: Stretch) => void;
  readonly showSection: (index: number) => void;
  readonly point: (at: number | null) => void;
  readonly reset: () => void;
};

export type Focus = Actions & State;

const same = (a: Stretch | null, b: Stretch): boolean => a?.from === b.from && a.to === b.to;

/** What the rider is looking at, so that the map, the graph and the text all show the same thing. */
export const useFocus = (route: Route): Focus => {
  const [state, setState] = useState(START);
  const { climbs, distance, sections } = route;
  const point = useCallback(
    (cursor: number | null) => {
      setState((before) => {
        const section = cursor === null ? -1 : sections.findIndex(({ to }) => cursor < to);
        return { ...before, cursor, section: section === -1 ? before.section : section };
      });
    },
    [sections],
  );
  const reset = useCallback(() => {
    setState((before) => ({ ...START, lens: before.lens }));
  }, []);
  const actions = useMemo<Actions>(
    () => ({
      point,
      read: (lens) => {
        setState((before) => (before.lens === lens ? before : { ...before, climb: null, kind: null, lens }));
      },
      reset,
      showLens: (lens) => {
        setState({ ...START, lens });
      },
      showSection: (section) => {
        setState((before) => ({ ...before, cursor: null, section }));
      },
      toggleClimb: (index) => {
        setState((before) => {
          const climb = climbs[index];
          return climb === undefined || before.climb === index
            ? START
            : {
                ...START,
                climb: index,
                stretch: {
                  from: Math.max(0, climb.from - AROUND),
                  to: Math.min(distance, climb.to + AROUND),
                },
              };
        });
      },
      toggleKind: (lens, kind) => {
        setState((before) => ({ ...START, kind: before.kind === kind ? null : kind, lens }));
      },
      toggleStretch: (stretch) => {
        setState((before) => ({
          ...START,
          lens: before.lens,
          stretch: same(before.stretch, stretch) ? null : stretch,
        }));
      },
    }),
    [climbs, distance, point, reset],
  );
  return { ...state, ...actions };
};

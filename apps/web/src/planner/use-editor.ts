import { useCallback, useMemo, useState } from 'react';

import type { Plan } from './plan.ts';

type History = { readonly past: readonly Plan[]; readonly plan: Plan; readonly future: readonly Plan[] };

export type Editor = {
  readonly plan: Plan;
  readonly change: (next: (plan: Plan) => Plan) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
};

const FURTHEST = 200;

/** The plan, and every step that led to it. Routes are remembered, so going back is instant. */
export const useEditor = (first: () => Plan): Editor => {
  const [history, setHistory] = useState<History>(() => ({ future: [], past: [], plan: first() }));
  const { future, past, plan } = history;
  const change = useCallback((next: (plan: Plan) => Plan) => {
    setHistory((before) => {
      const after = next(before.plan);
      return after === before.plan
        ? before
        : { future: [], past: [...before.past, before.plan].slice(-FURTHEST), plan: after };
    });
  }, []);
  const undo = useCallback(() => {
    setHistory((now) => {
      const before = now.past.at(-1);
      return before === undefined
        ? now
        : { future: [now.plan, ...now.future], past: now.past.slice(0, -1), plan: before };
    });
  }, []);
  const redo = useCallback(() => {
    setHistory((now) => {
      const [after, ...rest] = now.future;
      return after === undefined ? now : { future: rest, past: [...now.past, now.plan], plan: after };
    });
  }, []);
  return useMemo(
    () => ({ canRedo: future.length > 0, canUndo: past.length > 0, change, plan, redo, undo }),
    [future, past, plan, change, undo, redo],
  );
};

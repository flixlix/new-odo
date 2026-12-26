import { useCallback, useEffect, useRef, useState } from 'react';

import { useReducedMotion } from './use-media.ts';

const SECONDS = 28;

type Way = {
  readonly distance: number;
  /** Where the ride goes on from. */
  readonly at: number;
  /** Where to stop on the way for riders who prefer less motion, in metres from the start. */
  readonly steps: readonly number[];
  readonly onMove: (at: number) => void;
  readonly onEnd: () => void;
};

type RideThrough = {
  readonly playing: boolean;
  /** Whether the dot flows along the way, rather than jumping from step to step. */
  readonly flowing: boolean;
  readonly play: () => void;
  readonly stop: () => void;
};

/** Moves along the ride by itself: the whole way in under half a minute. */
export const useRideThrough = ({ distance, at, steps, onMove, onEnd }: Way): RideThrough => {
  const [playing, setPlaying] = useState(false);
  const still = useReducedMotion();
  const position = useRef(at);
  useEffect(() => {
    position.current = at;
  }, [at]);

  useEffect(() => {
    if (!playing || still) {
      return;
    }
    let last = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      // A tab in the background gets no frames, and should not jump ahead afterwards.
      const passed = Math.min(now - last, 100);
      last = now;
      position.current += (passed / 1000 / SECONDS) * distance;
      if (position.current >= distance) {
        setPlaying(false);
        onEnd();
      } else {
        onMove(position.current);
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [playing, still, distance, onMove, onEnd]);

  useEffect(() => {
    if (!playing || !still) {
      return;
    }
    const timer = setInterval(
      () => {
        const next = steps.find((step) => step > position.current);
        if (next === undefined) {
          setPlaying(false);
          onEnd();
        } else {
          position.current = next;
          onMove(next);
        }
      },
      (SECONDS * 1000) / Math.max(1, steps.length),
    );
    return () => {
      clearInterval(timer);
    };
  }, [playing, still, steps, onMove, onEnd]);

  const stop = useCallback(() => {
    setPlaying(false);
  }, []);
  const play = useCallback(() => {
    setPlaying(true);
  }, []);
  return { flowing: playing && !still, play, playing, stop };
};

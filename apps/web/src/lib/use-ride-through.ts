import { useCallback, useEffect, useRef, useState } from 'react';

const SECONDS = 26;
/** The map redraws its marker for every step, so thirty a second are plenty. */
const FRAME = 33;

type RideThrough = {
  readonly playing: boolean;
  readonly toggle: () => void;
  readonly stop: () => void;
};

/** Moves along the ride by itself: the whole way in under half a minute. */
export const useRideThrough = (
  distance: number,
  cursor: number | null,
  onCursor: (at: number) => void,
): RideThrough => {
  const [playing, setPlaying] = useState(false);
  const at = useRef(0);
  useEffect(() => {
    at.current = cursor ?? 0;
  }, [cursor]);
  useEffect(() => {
    if (!playing) {
      return;
    }
    let last = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const passed = now - last;
      if (passed >= FRAME) {
        last = now;
        // A tab in the background gets no frames, and should not jump ahead afterwards.
        at.current = Math.min(distance, at.current + (Math.min(passed, 100) / 1000 / SECONDS) * distance);
        onCursor(at.current);
      }
      if (at.current >= distance) {
        setPlaying(false);
      } else {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [playing, distance, onCursor]);
  const stop = useCallback(() => {
    setPlaying(false);
  }, []);
  const toggle = useCallback(() => {
    if (at.current >= distance) {
      at.current = 0;
    }
    setPlaying((before) => !before);
  }, [distance]);
  return { playing, stop, toggle };
};

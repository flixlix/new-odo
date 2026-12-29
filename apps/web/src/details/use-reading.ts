import { useRef } from 'react';
import type { RefObject } from 'react';

import { scrolling } from '#web/lib/motion.ts';

import type { Lens } from './lens.ts';

/** Pixels below the top of the page at which a part counts as being read. */
const READING_LINE = 130;
/** How long the page may scroll by itself after a tap before it counts as reading on. */
const HUSH = 900;

const LENSES: readonly Lens[] = ['climbs', 'surface', 'roads', 'traffic', 'scenery', 'wind', 'shade'];

export type Reading = {
  readonly page: RefObject<HTMLDivElement | null>;
  readonly onScroll: () => void;
  /** Someone chose a topic, which scrolling should not undo at once. */
  readonly hush: () => void;
  /** Goes to the part about a topic, or as soon as the page with it is there. */
  readonly scrollTo: (lens: Lens) => void;
  readonly onOpen: () => void;
};

/** The map and the graph take on the topic of the part being read. */
export const useReading = (read: (lens: Lens) => void): Reading => {
  const page = useRef<HTMLDivElement>(null);
  const quietUntil = useRef(0);
  const wanted = useRef<Lens>(null);
  const hush = (): void => {
    quietUntil.current = performance.now() + HUSH;
  };
  const partOf = (lens: Lens): Element | null => page.current?.querySelector(`[data-lens=${lens}]`) ?? null;
  const scrollTo = (lens: Lens): void => {
    hush();
    const part = partOf(lens);
    wanted.current = part === null ? lens : null;
    part?.scrollIntoView({ behavior: scrolling(), block: 'start' });
  };
  return {
    hush,
    onOpen: () => {
      if (wanted.current !== null) {
        scrollTo(wanted.current);
      }
    },
    onScroll: () => {
      if (page.current === null || performance.now() < quietUntil.current) {
        return;
      }
      const line = page.current.getBoundingClientRect().top + READING_LINE;
      const reached = LENSES.filter((lens) => {
        const part = partOf(lens);
        return part !== null && part.getBoundingClientRect().top < line;
      });
      read(reached.at(-1) ?? 'climbs');
    },
    page,
    scrollTo,
  };
};

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Which child of a scroller has the reader's attention. An observer rather
 * than scroll snap events, because Safari and Firefox do not send those.
 */
export const useVisible = (
  count: number,
  rootMargin: string,
  /** Where everything is visible at once, scrolling says nothing about attention. */
  enabled = true,
): {
  readonly scroller: React.RefObject<HTMLElement | null>;
  readonly visible: number;
  readonly setVisible: (index: number) => void;
} => {
  const scroller = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(0);
  const read = useCallback((entries: IntersectionObserverEntry[]) => {
    const [most] = entries
      .filter((entry) => entry.isIntersecting)
      .toSorted((a, b) => b.intersectionRatio - a.intersectionRatio);
    const target = most?.target;
    const index = target instanceof HTMLElement ? Number(target.dataset['index']) : Number.NaN;
    if (!Number.isNaN(index)) {
      setVisible(index);
    }
  }, []);
  useEffect(() => {
    const root = scroller.current;
    if (root === null || count === 0 || !enabled) {
      return;
    }
    const observer = new IntersectionObserver(read, { root, rootMargin, threshold: [0, 0.6] });
    for (const child of root.querySelectorAll('[data-index]')) {
      observer.observe(child);
    }
    return () => {
      observer.disconnect();
    };
  }, [count, enabled, read, rootMargin]);
  return { scroller, setVisible, visible };
};

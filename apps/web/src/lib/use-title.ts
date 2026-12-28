import { useEffect } from 'react';

/** Names the tab, so that open rides can be told apart there and in the browser's history. */
export const useTitle = (title: string | null): void => {
  useEffect(() => {
    document.title = title === null ? 'odo' : `${title} · odo`;
  }, [title]);
};

import { calm, find, findAll } from './find.ts';

const hero = find('.hero');
const row = find('.tiles');
const tiles = findAll('.tile');

const show = (tile: HTMLElement): void => {
  const { loop } = tile.dataset;
  if (loop === undefined || loop === hero.dataset['loop']) {
    return;
  }
  hero.dataset['loop'] = loop;
  for (const other of tiles) {
    other.setAttribute('aria-pressed', String(other === tile));
  }
};

/** Whether the tiles are a row to swipe, as in the app. */
const swiped = (): boolean => row.scrollWidth > row.clientWidth + 1;

/** Whether only one tile fits, so that the one in the middle is the one that is meant. */
const alone = (tile: HTMLElement): boolean => row.clientWidth < tile.offsetWidth * 2;

const glide = (tile: HTMLElement): void => {
  if (swiped()) {
    const left = tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2;
    row.scrollTo({ behavior: calm() ? 'instant' : 'smooth', left });
  }
};

// Shows each ride once, then rests on the first. Whoever touches the page takes over.
const taken = new AbortController();
const TURN = 2600;

const present = (turn: number): void => {
  const tile = tiles[turn % tiles.length];
  if (taken.signal.aborted || tile === undefined || swiped()) {
    return;
  }
  show(tile);
  if (turn < tiles.length) {
    globalThis.setTimeout(() => {
      present(turn + 1);
    }, TURN);
  }
};

for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) {
  globalThis.addEventListener(
    event,
    () => {
      taken.abort();
    },
    { capture: true, passive: true, signal: taken.signal },
  );
}

for (const tile of tiles) {
  tile.addEventListener('click', () => {
    taken.abort();
    show(tile);
    glide(tile);
  });
}

// Swiping to a tile picks it.
const inTheMiddle = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting && target instanceof HTMLElement && alone(target) && taken.signal.aborted) {
        show(target);
      }
    }
  },
  { root: row, threshold: 0.75 },
);
for (const tile of tiles) {
  inTheMiddle.observe(tile);
}

if (!calm()) {
  globalThis.setTimeout(() => {
    present(1);
  }, TURN + 1200);
}

// What the drawings and the dot that moves over them have to agree on.

/** Metres above the sea at the bottom and at the top of every graph of the ride. */
export const LOWEST = 385;
export const HIGHEST = 574;

/** The map of the opened ride in pixels, with its middle at 0. */
export const MAP = { height: 900, width: 1200 } as const;
export const PIXELS_PER_KM = 110;

/** The graph under it, in units of its drawing. */
export const GRAPH = { height: 150, width: 1000 } as const;

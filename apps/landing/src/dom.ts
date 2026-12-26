/** Finds an element the page cannot do without. */
export const find = <T extends Element>(selector: string, kind: new () => T): T => {
  const element = document.querySelector(selector);
  if (!(element instanceof kind)) {
    throw new TypeError(`The page has no ${selector}.`);
  }
  return element;
};

export const context = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const found = canvas.getContext('2d');
  if (found === null) {
    throw new Error('This browser cannot draw.');
  }
  return found;
};

/** Matches a canvas to its size on the page, sharp but not wasteful. */
export const fit = (canvas: HTMLCanvasElement): { height: number; width: number } => {
  const { clientHeight: height, clientWidth: width } = canvas;
  const density = Math.min(2, globalThis.devicePixelRatio);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  context(canvas).setTransform(density, 0, 0, density, 0, 0);
  return { height, width };
};

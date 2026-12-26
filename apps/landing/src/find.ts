/** Finds an element the page cannot do without. */
export const find = (selector: string): HTMLElement => {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new TypeError(`The page has no ${selector}.`);
  }
  return element;
};

export const findAll = (selector: string): readonly HTMLElement[] =>
  [...document.querySelectorAll(selector)].filter((element) => element instanceof HTMLElement);

export const calm = (): boolean => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

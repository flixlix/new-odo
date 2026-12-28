import type { JSX } from 'react';

/** A faint, made-up map beside the content of pages that have no map of their own. */
export const MapBackdrop = ({ wide = false }: { readonly wide?: boolean }): JSX.Element => (
  <div className={`map-backdrop ${wide ? 'map-backdrop-wide' : ''}`} aria-hidden />
);

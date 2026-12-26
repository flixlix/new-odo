/**
 * PROTOTYPE, throwaway. Three directions for odo's main interface and its graphs,
 * on four recorded rides. Switch with the bar at the bottom, the arrow keys, or #a, #b, #c.
 */
import '@fontsource-variable/hanken-grotesk/wght.css';
import './style.css';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { VariantA } from './variant-a.tsx';
import { VariantB } from './variant-b.tsx';
import { VariantC } from './variant-c.tsx';

const VARIANTS = [
  { key: 'a', name: 'One axis', View: VariantA },
  { key: 'b', name: 'Itinerary', View: VariantB },
  { key: 'c', name: 'Relief', View: VariantC },
];
const fromAddress = (): number => Math.max(0, VARIANTS.findIndex((v) => v.key === location.hash.slice(1)));

const Prototype = (): ReactNode => {
  const [index, setIndex] = useState(fromAddress);
  const go = (next: number): void => {
    const i = (next + VARIANTS.length) % VARIANTS.length;
    history.replaceState(null, '', `#${VARIANTS[i]!.key}`);
    setIndex(i);
  };
  useEffect(() => {
    const hash = (): void => setIndex(fromAddress());
    const key = (e: KeyboardEvent): void => {
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable], [role=slider]')) return;
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
    };
    addEventListener('hashchange', hash);
    addEventListener('keydown', key);
    return () => { removeEventListener('hashchange', hash); removeEventListener('keydown', key); };
  }, [index]);
  const { View } = VARIANTS[index]!;
  return (
    <>
      <div className="stage"><View key={index} /></div>
      <nav className="switch" aria-label="Prototype directions">
        <button type="button" aria-label="Previous direction" onClick={() => go(index - 1)}>‹</button>
        {VARIANTS.map((v, i) => <button key={v.key} type="button" aria-pressed={i === index} onClick={() => go(i)}>{v.key.toUpperCase()} <span>{v.name}</span></button>)}
        <button type="button" aria-label="Next direction" onClick={() => go(index + 1)}>›</button>
      </nav>
    </>
  );
};

createRoot(document.querySelector('#root')!).render(<Prototype />);

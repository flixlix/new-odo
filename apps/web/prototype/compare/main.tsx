import './api.ts';
import './compare.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { StrictMode, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';

import { queryClient as newClient } from '../../src/lib/queries.ts';
import { router as newRouter } from '../../src/router.tsx';
import { rides } from './api.ts';
import { Desk } from './media.ts';
import { queryClient as nowClient } from './now/src/lib/queries.ts';
import { router as nowRouter } from './now/src/router.tsx';

type Side = 'new' | 'now';
const APPS = { new: { client: newClient, router: newRouter }, now: { client: nowClient, router: nowRouter } } as const;
const first = `/route/${rides[0]!.route.id}`;
for (const { router } of Object.values(APPS)) {
  // oxlint-disable-next-line typescript/no-explicit-any
  (router as any).update({ ...router.options, history: createMemoryHistory({ initialEntries: ['/', first] }) });
}

const App = ({ side }: { side: Side }): JSX.Element => {
  const { client, router } = APPS[side];
  return <QueryClientProvider client={client}><RouterProvider router={router as never} /></QueryClientProvider>;
};

const useWide = (): boolean => {
  const [wide, setWide] = useState(innerWidth >= 1100);
  useEffect(() => {
    const read = (): void => setWide(innerWidth >= 1100);
    addEventListener('resize', read);
    return () => removeEventListener('resize', read);
  }, []);
  return wide;
};

const Switch = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }): JSX.Element => (
  <div role="group" aria-label={label} className="flex rounded-full bg-white/12 p-1">
    {options.map(([v, text]) => (
      <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
        className="min-h-9 rounded-full px-4 text-[14px] text-white aria-pressed:bg-white aria-pressed:font-bold aria-pressed:text-ink">{text}</button>
    ))}
  </div>
);

const Page = (): JSX.Element => {
  const wide = useWide();
  const [size, setSize] = useState<'desktop' | 'phone'>('phone');
  const [side, setSide] = useState<Side>('new');
  const both = wide && size === 'phone';
  const flip = (next: Side): void => {
    // Both sides show the same screen, so that only the design changes.
    const { href } = APPS[side].router.history.location;
    APPS[next].router.history.push(href);
    setSide(next);
  };
  return (
    <Desk value={wide && size === 'desktop'}>
      <div className="flex h-svh flex-col">
        <header className="flex shrink-0 items-center justify-center gap-3 bg-ink px-3 py-1.5">
          {wide ? <Switch label="Size" value={size} onChange={setSize} options={[['phone', 'Phone'], ['desktop', 'Desktop']]} /> : null}
          {both ? null : <Switch label="Version" value={side} onChange={flip} options={[['now', 'Now'], ['new', 'New']]} />}
        </header>
        {both ? (
          <div className="flex min-h-0 flex-1 items-center justify-center gap-24 px-6 py-5">
            {(['now', 'new'] as const).map((s) => (
              <section key={s} className="flex h-full min-h-0 flex-col items-center gap-4">
                <h1 className="text-lg font-bold">{s === 'now' ? 'Now' : 'New'}</h1>
                <div className="flex min-h-0 flex-1 items-start pt-2 pb-3"><div className="app phone"><App side={s} /></div></div>
              </section>
            ))}
          </div>
        ) : (
          <div className={`min-h-0 flex-1 ${wide ? 'desk' : ''}`}><div className="app"><App key={side} side={side} /></div></div>
        )}
      </div>
    </Desk>
  );
};

createRoot(document.querySelector('#root')!).render(<StrictMode><Page /></StrictMode>);

import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';

import { MapBackdrop } from '#web/components/map-backdrop.tsx';

export const Lost = (): JSX.Element => (
  <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
    <MapBackdrop />
    <h1 className="text-3xl font-bold tracking-[-0.025em] text-balance">This road ends here.</h1>
    <Link to="/" className="font-bold text-primary underline underline-offset-4">
      Back to the map
    </Link>
  </main>
);

export const Broken = ({ error }: { readonly error: unknown }): JSX.Element => (
  <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
    <MapBackdrop />
    <h1 className="text-3xl font-bold tracking-[-0.025em] text-balance">
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </h1>
    <a href="/" className="font-bold text-primary underline underline-offset-4">
      Try again
    </a>
  </main>
);

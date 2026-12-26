import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';

import { MapBackdrop } from '#web/components/map-backdrop.tsx';

export const Lost = (): JSX.Element => (
  <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
    <MapBackdrop />
    <h1 className="text-2xl font-bold">This road ends here.</h1>
    <Link to="/" className="text-primary underline underline-offset-4">
      Back to the map
    </Link>
  </main>
);

export const Broken = ({ error }: { readonly error: unknown }): JSX.Element => (
  <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
    <MapBackdrop />
    <h1 className="text-2xl font-bold">{error instanceof Error ? error.message : 'Something went wrong.'}</h1>
    <a href="/" className="text-primary underline underline-offset-4">
      Try again
    </a>
  </main>
);

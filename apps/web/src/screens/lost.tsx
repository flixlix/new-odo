import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';

import { MapBackdrop } from '#web/components/map-backdrop.tsx';
import { ApiFailureError } from '#web/lib/api.ts';
import { useTitle } from '#web/lib/use-title.ts';

const LINK = 'font-bold text-primary underline underline-offset-4';
const PAGE = 'grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center';
const TITLE = 'text-3xl font-bold tracking-[-0.025em] text-balance';

/** A page that does not exist, or a ride that could not be opened. Either way there is a way on. */
export const Lost = ({ reason }: { readonly reason?: string }): JSX.Element => {
  useTitle('Not found');
  return (
    <main className={PAGE}>
      <MapBackdrop />
      <h1 className={TITLE}>This road ends here.</h1>
      {reason === undefined ? null : <p className="text-muted">{reason}</p>}
      <Link to="/" className={LINK}>
        Back to the map
      </Link>
    </main>
  );
};

export const Broken = ({ error }: { readonly error: unknown }): JSX.Element => (
  <main className={PAGE}>
    <MapBackdrop />
    <h1 className={TITLE}>
      {/* Only the API's own messages are written for riders. */}
      {error instanceof ApiFailureError ? error.message : 'Something went wrong.'}
    </h1>
    <a href="/" className={LINK}>
      Try again
    </a>
  </main>
);

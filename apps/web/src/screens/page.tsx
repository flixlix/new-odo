import { useRouter } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import type { JSX, ReactNode } from 'react';

import { MapBackdrop } from '#web/components/map-backdrop.tsx';

/** A plain page with a way back, for settings and lists. */
export const Page = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): JSX.Element => {
  const router = useRouter();
  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 pb-16">
      <MapBackdrop />
      <header className="sticky top-0 z-10 -mx-5 flex items-center gap-1 bg-canvas/95 px-2 pt-[calc(6px+env(safe-area-inset-top,0px))] pb-2">
        <button
          type="button"
          aria-label="Back"
          className="press grid size-11 place-items-center rounded-full"
          onClick={() => {
            if (router.history.canGoBack()) {
              router.history.back();
            } else {
              void router.navigate({ to: '/' });
            }
          }}
        >
          <ChevronLeft className="size-7" aria-hidden />
        </button>
        <h1 className="text-xl font-bold">{title}</h1>
      </header>
      {children}
    </main>
  );
};

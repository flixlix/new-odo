import { useRouter } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import type { JSX, ReactNode } from 'react';

import { MapBackdrop } from '#web/components/map-backdrop.tsx';
import { useTitle } from '#web/lib/use-title.ts';

/** A plain page with a way back, for settings and lists. */
export const Page = ({
  title,
  wide = false,
  children,
}: {
  readonly title: string;
  /** Has two columns on a desk. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}): JSX.Element => {
  const router = useRouter();
  useTitle(title);
  return (
    <main className={`mx-auto min-h-dvh max-w-xl px-5 pb-16 ${wide ? 'lg:max-w-5xl' : ''}`}>
      <MapBackdrop wide={wide} />
      <header className="sticky top-0 z-10 -mx-5 flex items-center gap-1 bg-linear-to-b from-canvas from-80% to-canvas/0 px-2 pt-[calc(0.375rem+env(safe-area-inset-top,0px))] pb-4">
        <button
          type="button"
          aria-label="Back"
          className="press grid size-11 place-items-center rounded-full hover:bg-ink/5"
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
        <h1 className="text-2xl font-bold tracking-[-0.02em]">{title}</h1>
      </header>
      {children}
    </main>
  );
};

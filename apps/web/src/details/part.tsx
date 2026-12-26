import type { JSX, ReactNode } from 'react';

import type { Lens } from './lens.ts';

/** One block of the details page: a title, a sentence that sums it up, and the data. */
export const Part = ({
  title,
  text,
  lens,
  children,
}: {
  readonly title: string;
  readonly text?: string | undefined;
  /** The topic that the map and the graph take on while this part is being read. */
  readonly lens?: Lens;
  readonly children: ReactNode;
}): JSX.Element => (
  <section data-lens={lens} className="border-t border-line py-6">
    <h2 className="text-xl font-bold">{title}</h2>
    {text === undefined ? null : <p className="mt-1 text-muted">{text}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

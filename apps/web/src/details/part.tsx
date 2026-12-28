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
  readonly children?: ReactNode;
}): JSX.Element => (
  <section data-lens={lens} className="card mt-3 px-5 pt-4.5 pb-5">
    <h2 className="text-[1.1875rem] font-bold tracking-[-0.015em]">{title}</h2>
    {text === undefined ? null : <p className="mt-0.5 text-[0.9375rem] text-pretty text-muted">{text}</p>}
    {children === undefined || children === null ? null : <div className="mt-4">{children}</div>}
  </section>
);

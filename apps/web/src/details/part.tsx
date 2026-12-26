import type { JSX, ReactNode } from 'react';

/** One block of the details page: a title, a sentence that sums it up, and the data. */
export const Part = ({
  title,
  text,
  action,
  children,
}: {
  readonly title: string;
  readonly text?: string | undefined;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}): JSX.Element => (
  <section className="border-t border-line py-6">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-bold">{title}</h2>
      {action}
    </div>
    {text === undefined ? null : <p className="mt-1 text-muted">{text}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

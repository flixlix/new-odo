import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';

/** A card that is open as long as it suits, until the rider decides. Closed, it still says what is set. */
export const Fold = ({
  icon: Icon,
  title,
  summary,
  open: suggested,
  children,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly summary?: string;
  readonly open: boolean;
  readonly children: ReactNode;
}): JSX.Element => {
  const [wanted, setWanted] = useState<boolean | null>(null);
  const open = wanted ?? suggested;
  return (
    <section className="card px-5 py-2" aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        className="press flex min-h-12 w-full items-center gap-3 text-left leading-tight"
        onClick={() => {
          setWanted(!open);
        }}
      >
        <Icon className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          {open || summary === undefined ? null : (
            <span className="mt-0.5 block truncate text-[0.875rem] text-muted">{summary}</span>
          )}
        </span>
        <ChevronDown
          className={`size-5 shrink-0 text-muted transition-transform duration-200 ease-swift motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open ? <div className="pt-2 pb-3">{children}</div> : null}
    </section>
  );
};

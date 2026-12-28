import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { stepBack } from '#web/lib/behind.ts';

type SheetProps = {
  readonly title: string;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
};

/** A native modal dialog, so Escape, focus and the back gesture behave as the platform does. */
export const Sheet = ({ title, open, onClose, children }: SheetProps): JSX.Element => {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  /** Outlives `open` until the sheet is gone, or it would shrink to its title on the way out. */
  const [filled, setFilled] = useState(open);
  if (open && !filled) {
    setFilled(true);
  }
  useEffect(() => {
    if (open && dialog.current?.open === false) {
      dialog.current.showModal();
    } else if (!open) {
      dialog.current?.close();
    }
  }, [open]);
  useEffect(() => (open ? stepBack() : undefined), [open]);
  useEffect(() => {
    if (open || !filled) {
      return;
    }
    let reopened = false;
    const empty = async (): Promise<void> => {
      await Promise.allSettled((dialog.current?.getAnimations() ?? []).map(async ({ finished }) => finished));
      if (!reopened) {
        setFilled(false);
      }
    };
    void empty();
    return () => {
      reopened = true;
    };
  }, [open, filled]);
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={id}
      closedby="any"
      inert={!open}
      onClose={onClose}
    >
      <header className="sticky -top-3 z-10 -mx-5 mb-3 flex items-center justify-between bg-canvas px-5 py-2">
        <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          className="press -mr-1 grid size-10 place-items-center rounded-full bg-recess text-muted before:absolute before:size-11"
          onClick={onClose}
        >
          <X className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      </header>
      {filled ? children : null}
    </dialog>
  );
};

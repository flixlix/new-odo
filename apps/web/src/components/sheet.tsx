import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { JSX, ReactNode } from 'react';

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
  useEffect(() => {
    if (open && dialog.current?.open === false) {
      dialog.current.showModal();
    } else if (!open) {
      dialog.current?.close();
    }
  }, [open]);
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby={id} closedby="any" onClose={onClose}>
      <header className="sticky -top-3 z-10 -mx-5 mb-3 flex items-center justify-between bg-canvas px-5 py-2">
        <h2 id={id} className="text-xl font-bold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          className="press -mr-2 grid size-11 place-items-center rounded-full"
          onClick={onClose}
        >
          <X className="size-6" aria-hidden />
        </button>
      </header>
      {open ? children : null}
    </dialog>
  );
};

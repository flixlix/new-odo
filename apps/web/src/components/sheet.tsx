import { X } from 'lucide-react';
import { useRef } from 'react';
import type { JSX, ReactNode } from 'react';

import { useMedia, useReducedMotion } from '#web/lib/use-media.ts';

import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from './ui/drawer.tsx';
import { Sheet as SidePanel, SheetClose, SheetContent, SheetTitle } from './ui/sheet.tsx';

type SheetProps = {
  readonly title: string;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
};

const TITLE = 'text-2xl font-bold tracking-[-0.02em]';
const HEADER = 'flex items-center justify-between px-5 py-3';
const BODY =
  'min-h-0 overflow-y-auto overscroll-contain px-5 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]';

const Cross = (): JSX.Element => <X className="size-5" strokeWidth={2.5} aria-label="Close" />;
const CLOSE = 'press -mr-1 grid size-10 place-items-center rounded-full bg-recess text-muted';

/** A drawer on a phone, with the page scaled back behind it, and a sheet at the side on a desk. */
export const Sheet = ({ title, open, onClose, children }: SheetProps): JSX.Element => {
  const wide = useMedia('(min-width: 768px)');
  const still = useReducedMotion();
  const opener = useRef<Element>(null);
  const content = {
    // The title says it all.
    'aria-describedby': undefined,
    // Radix only knows where to return to from a trigger of its own.
    onCloseAutoFocus: () => {
      if (opener.current instanceof HTMLElement) {
        opener.current.focus({ preventScroll: true });
      }
    },
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
  };
  return wide ? (
    <SidePanel open={open} onOpenChange={onClose}>
      <SheetContent {...content}>
        <header className={HEADER}>
          <SheetTitle className={TITLE}>{title}</SheetTitle>
          <SheetClose className={CLOSE}>
            <Cross />
          </SheetClose>
        </header>
        <div className={BODY}>{children}</div>
      </SheetContent>
    </SidePanel>
  ) : (
    // Vaul leaves the focus on the page behind without this. It goes to the button that closes, not to a field.
    // oxlint-disable-next-line jsx-a11y/no-autofocus
    <Drawer open={open} onOpenChange={onClose} shouldScaleBackground={!still} autoFocus>
      <DrawerContent {...content}>
        <header className={HEADER}>
          <DrawerTitle className={TITLE}>{title}</DrawerTitle>
          <DrawerClose className={CLOSE}>
            <Cross />
          </DrawerClose>
        </header>
        <div className={BODY}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
};

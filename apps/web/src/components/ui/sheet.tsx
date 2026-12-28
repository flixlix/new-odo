import { Dialog as SheetPrimitive } from 'radix-ui';
import type { ComponentProps, JSX } from 'react';

export const Sheet = SheetPrimitive.Root;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;

/** The sheet of shadcn/ui, in the colours of odo. */
export const SheetContent = ({
  children,
  ...props
}: ComponentProps<typeof SheetPrimitive.Content>): JSX.Element => (
  <SheetPrimitive.Portal>
    <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
    <SheetPrimitive.Content
      className="fixed inset-y-0 right-0 z-50 flex w-120 max-w-full flex-col bg-canvas pt-2 shadow-float outline-none ease-swift data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:duration-300 data-[state=open]:slide-in-from-right motion-reduce:animate-none!"
      {...props}
    >
      {children}
    </SheetPrimitive.Content>
  </SheetPrimitive.Portal>
);

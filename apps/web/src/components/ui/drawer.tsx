import type { ComponentProps, JSX } from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';

export const Drawer = DrawerPrimitive.Root;
export const DrawerClose = DrawerPrimitive.Close;
export const DrawerTitle = DrawerPrimitive.Title;

/** The drawer of shadcn/ui, in the colours of odo. */
export const DrawerContent = ({
  children,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Content>): JSX.Element => (
  <DrawerPrimitive.Portal>
    <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/40" />
    <DrawerPrimitive.Content
      className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-[1.75rem] bg-canvas outline-none motion-reduce:animate-none!"
      {...props}
    >
      <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-ink/15" />
      {children}
    </DrawerPrimitive.Content>
  </DrawerPrimitive.Portal>
);

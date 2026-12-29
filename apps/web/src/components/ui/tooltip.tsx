import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ComponentProps, JSX } from 'react';

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

/** Without a delay, as shadcn/ui does it. A tooltip that waits for the mouse would hold up the next one. */
export const TooltipProvider = ({
  delayDuration = 0,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Provider>): JSX.Element => (
  <TooltipPrimitive.Provider delayDuration={delayDuration} disableHoverableContent {...props} />
);

/** The tooltip of shadcn/ui, in the colours of odo. */
export const TooltipContent = ({
  children,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>): JSX.Element => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      sideOffset={sideOffset}
      collisionPadding={8}
      className="z-50 max-w-72 origin-(--radix-tooltip-content-transform-origin) animate-in rounded-xl bg-ink px-3 py-1.5 text-[0.875rem] leading-snug text-balance text-white fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=instant-open]:animate-none motion-reduce:animate-none!"
      {...props}
    >
      {children}
      <TooltipPrimitive.Arrow className="fill-ink" />
    </TooltipPrimitive.Content>
  </TooltipPrimitive.Portal>
);

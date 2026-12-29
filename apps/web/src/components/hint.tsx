import type { ComponentProps, JSX, ReactNode } from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip.tsx';

/** Says more about the one element inside, as soon as the mouse or the keyboard gets there. */
export const Hint = ({
  text,
  more,
  side,
  children,
}: {
  readonly text: string;
  readonly more?: string;
  readonly side?: ComponentProps<typeof TooltipContent>['side'];
  readonly children: ReactNode;
}): JSX.Element => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side={side}>
      <span className="block font-bold">{text}</span>
      {more === undefined ? null : <span className="block text-white/75">{more}</span>}
    </TooltipContent>
  </Tooltip>
);

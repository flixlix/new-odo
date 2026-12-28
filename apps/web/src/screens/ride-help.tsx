import type { HazardKind, LatLon, RerouteReason } from '@odo/contract';
import { useMutation } from '@tanstack/react-query';
import { Construction, House, OctagonX, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JSX } from 'react';
import { z } from 'zod';

import { Button, Problem } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { request } from '#web/lib/api.ts';

const HAZARDS: readonly (readonly [HazardKind, string, LucideIcon])[] = [
  ['blocked', 'The way is blocked', OctagonX],
  ['construction', 'Construction', Construction],
  ['hazard', 'Something dangerous', TriangleAlert],
];

export type Reroute = (reason: RerouteReason) => void;

export const HelpSheet = ({
  open,
  position,
  atHome,
  onClose,
  onReroute,
  onReported,
}: {
  readonly open: boolean;
  readonly position: LatLon | null;
  /** Whether there is no way home to look for. */
  readonly atHome: boolean;
  readonly onClose: () => void;
  readonly onReroute: Reroute;
  readonly onReported: () => void;
}): JSX.Element => {
  const report = useMutation({
    mutationFn: async (kind: HazardKind) =>
      request('POST', '/hazards', z.null(), { ...position, kind, note: '' }),
    onSuccess: (_, kind) => {
      onClose();
      if (kind === 'blocked') {
        onReroute('blocked');
      } else {
        onReported();
      }
    },
  });
  return (
    <Sheet title="What’s wrong?" open={open} onClose={onClose}>
      <div className="space-y-3">
        {atHome ? null : (
          <Button
            disabled={position === null}
            onClick={() => {
              onClose();
              onReroute('tired');
            }}
          >
            <House className="size-5" aria-hidden /> Take me home
          </Button>
        )}
        <p className="pt-2 text-[0.9375rem] text-muted">
          {position === null
            ? 'odo has to know where you are for this. It is still looking for you.'
            : `${atHome ? 'Tell' : 'Or tell'} other riders what is here:`}
        </p>
        {HAZARDS.map(([kind, label, Icon]) => (
          <Button
            key={kind}
            tone="quiet"
            className="justify-start!"
            disabled={position === null || report.isPending}
            onClick={() => {
              report.mutate(kind);
            }}
          >
            <Icon className="size-5" aria-hidden /> {label}
          </Button>
        ))}
        {report.error === null ? null : <Problem>{report.error.message}</Problem>}
      </div>
    </Sheet>
  );
};

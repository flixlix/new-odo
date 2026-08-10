import { Button } from "@odo-bike/ui";
import type { ReactNode } from "react";

export type SecondarySurfaceProps = {
  title: string;
  children: ReactNode;
  onBack: () => void;
};

export function SecondarySurface({
  title,
  children,
  onBack,
}: SecondarySurfaceProps) {
  return (
    <div className="space-y-6 p-6 md:p-8" aria-label={`${title} surface`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={onBack}>
          Back to Generate
        </Button>
      </div>
      {children}
    </div>
  );
}

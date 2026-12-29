import { Trash2 } from 'lucide-react';
import type { JSX } from 'react';

import { formatMark } from '#web/lib/format.ts';
import { placeParts } from '#web/lib/places.ts';

import { isLoop, numberOf } from './plan.ts';
import type { Plan } from './plan.ts';
import { STOP_ICON } from './services.ts';

const nameOf = (plan: Plan, index: number): string => {
  const { points } = plan;
  const point = points[index];
  if (point?.label !== undefined) {
    return placeParts(point.label).name;
  }
  if (index === 0) {
    return 'Start';
  }
  if (index === points.length - 1) {
    return 'End';
  }
  return point?.loose === true ? 'Added by odo' : `Point ${numberOf(plan, index)}`;
};

type PointsProps = {
  readonly plan: Plan;
  readonly marks: readonly number[] | null;
  readonly chosen: number | null;
  readonly onChoose: (index: number) => void;
  readonly onRemove: (index: number) => void;
};

/** Everything that holds the line, in riding order. */
export const PointsCard = ({ plan, marks, chosen, onChoose, onRemove }: PointsProps): JSX.Element => {
  const { points } = plan;
  const shown = isLoop(plan) ? points.slice(0, -1) : points;
  const isEnd = (index: number): boolean => index === points.length - 1;
  return (
    <section aria-label="Points">
      <ol className="card divide-y divide-line overflow-hidden rounded-[1.25rem]!">
        {shown.map((point, index) => {
          const Icon = point.stop === undefined ? null : STOP_ICON[point.stop];
          const mark = marks?.[index];
          return (
            <li
              key={point.id}
              className={`flex items-center gap-1 pr-1.5 pl-4 ${chosen === index ? 'bg-tint' : ''}`}
            >
              <button
                type="button"
                aria-pressed={chosen === index}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
                onClick={() => {
                  onChoose(index);
                }}
              >
                <span
                  className={`numbers grid size-6 shrink-0 place-items-center rounded-full text-[0.75rem] font-bold ${index === 0 ? 'bg-primary text-white' : 'border-2 border-ink'} ${isEnd(index) ? 'bg-ink text-white' : ''}`}
                  aria-hidden
                >
                  {Icon === null ? null : <Icon className="size-3.5" />}
                  {Icon === null && index > 0 && !isEnd(index) && point.loose !== true
                    ? numberOf(plan, index)
                    : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{nameOf(plan, index)}</span>
                {mark === undefined || index === 0 ? null : (
                  <span className="numbers text-[0.875rem] text-muted">{formatMark(mark)}</span>
                )}
              </button>
              <button
                type="button"
                aria-label={`Remove ${nameOf(plan, index)}`}
                className="press grid size-10 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-danger"
                onClick={() => {
                  onRemove(index);
                }}
              >
                <Trash2 className="size-4.5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/** What to do with the point that was clicked on the map. */
export const PointMenu = ({
  plan,
  index,
  mark,
  onRemove,
  onStraight,
}: {
  readonly plan: Plan;
  readonly index: number;
  readonly mark: number | undefined;
  readonly onRemove: () => void;
  /** Changes how to get here, by road or straight across. */
  readonly onStraight: () => void;
}): JSX.Element => {
  const straight = plan.legs[index - 1]?.mode === 'straight';
  return (
    <div className="flex origin-bottom animate-in items-center gap-1 rounded-2xl bg-white py-1 pr-1 pl-3.5 whitespace-nowrap shadow-float duration-150 ease-swift fade-in-0 zoom-in-95 motion-reduce:animate-none">
      <span className="mr-2 max-w-48 truncate text-[0.875rem] font-bold">
        {nameOf(plan, index)}
        {mark === undefined || index === 0 ? null : (
          <span className="numbers font-medium text-muted"> · {formatMark(mark)}</span>
        )}
      </span>
      {index === 0 ? null : (
        <button
          type="button"
          className="press h-9 rounded-xl px-2.5 text-[0.875rem] hover:bg-canvas"
          onClick={onStraight}
        >
          {straight ? 'By road to here' : 'Straight to here'}
        </button>
      )}
      <button
        type="button"
        className="press flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[0.875rem] text-danger hover:bg-canvas"
        onClick={onRemove}
      >
        <Trash2 className="size-4" aria-hidden /> Remove
      </button>
    </div>
  );
};

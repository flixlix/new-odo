import { ArrowLeftRight, FileUp, Maximize2, Redo2, Repeat, Route, Slash, Trash2, Undo2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import type { JSX } from 'react';

import type { Service } from './on-the-way.ts';
import type { LegMode } from './plan.ts';
import { SERVICES, SERVICE_ORDER } from './services.ts';

const BAR = 'pointer-events-auto flex rounded-full bg-white p-1 shadow-float';

const Tool = ({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  pressed,
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly pressed?: boolean;
}): JSX.Element => (
  <button
    type="button"
    aria-label={label}
    title={label}
    aria-pressed={pressed}
    disabled={disabled}
    className="press grid size-10 place-items-center rounded-full hover:bg-canvas disabled:opacity-30 disabled:hover:bg-transparent aria-pressed:bg-tint aria-pressed:text-deep"
    onClick={onClick}
  >
    <Icon className="size-5" aria-hidden />
  </button>
);

export type ToolbarProps = {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly points: number;
  readonly loop: boolean;
  readonly mode: LegMode;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onReverse: () => void;
  readonly onClose: () => void;
  readonly onClear: () => void;
  readonly onFit: () => void;
  readonly onMode: (mode: LegMode) => void;
  readonly onFile: (file: File) => void;
};

/** Everything that changes the line as a whole. */
export const Toolbar = (props: ToolbarProps): JSX.Element => {
  const { canUndo, canRedo, points, loop, mode } = props;
  const { onUndo, onRedo, onReverse, onClose, onClear, onFit, onMode, onFile } = props;
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Drawing">
      <div className={BAR}>
        <Tool icon={Undo2} label="Undo (⌘Z)" disabled={!canUndo} onClick={onUndo} />
        <Tool icon={Redo2} label="Redo (⇧⌘Z)" disabled={!canRedo} onClick={onRedo} />
      </div>
      <div className={BAR}>
        <Tool
          icon={Route}
          label="New points follow roads"
          pressed={mode === 'road'}
          onClick={() => {
            onMode('road');
          }}
        />
        <Tool
          icon={Slash}
          label="New points in a straight line"
          pressed={mode === 'straight'}
          onClick={() => {
            onMode('straight');
          }}
        />
      </div>
      <div className={BAR}>
        <Tool icon={Repeat} label="Back to the start" disabled={loop || points < 2} onClick={onClose} />
        <Tool
          icon={ArrowLeftRight}
          label="Ride it the other way round"
          disabled={points < 2}
          onClick={onReverse}
        />
        <Tool icon={Maximize2} label="Show the whole ride" disabled={points < 2} onClick={onFit} />
        <Tool
          icon={FileUp}
          label="Open a GPX file"
          onClick={() => {
            input.current?.click();
          }}
        />
        <Tool icon={Trash2} label="Start over" disabled={points === 0} onClick={onClear} />
      </div>
      <input
        ref={input}
        type="file"
        accept=".gpx,application/gpx+xml"
        className="hidden"
        aria-label="GPX file"
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.item(0) ?? null;
          currentTarget.value = '';
          if (file !== null) {
            onFile(file);
          }
        }}
      />
    </div>
  );
};

/** Shows what there is on the way. Clicking one on the map adds it to the ride. */
export const ServiceBar = ({
  shown,
  missing,
  disabled,
  onToggle,
}: {
  /** Chosen, but nowhere near the ride. */
  readonly missing: readonly Service[];
  readonly shown: readonly Service[];
  readonly disabled: boolean;
  readonly onToggle: (service: Service) => void;
}): JSX.Element => (
  <div className="flex items-start gap-2">
    {missing.length === 0 ? null : (
      <output className="max-w-56 rounded-2xl bg-white px-3.5 py-2 text-[0.8125rem] shadow-float">
        None along this ride: {missing.map((service) => SERVICES[service].label.toLowerCase()).join(', ')}
      </output>
    )}
    <div className={`${BAR} flex-col`} role="toolbar" aria-label="On the way" aria-orientation="vertical">
      {SERVICE_ORDER.map((service) => (
        <Tool
          key={service}
          icon={SERVICES[service].icon}
          label={`${SERVICES[service].label} on the way`}
          pressed={shown.includes(service)}
          disabled={disabled}
          onClick={() => {
            onToggle(service);
          }}
        />
      ))}
    </div>
  </div>
);

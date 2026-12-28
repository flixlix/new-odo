import { CalendarDays, ChevronDown } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { JSX } from 'react';

import { formatStart, toOffsetTime } from '#web/lib/format.ts';
import { atClock, clockOf, onDay, timesOn, toLocalTime } from '#web/lib/when.ts';

import { Calendar } from './calendar.tsx';

type WhenProps = {
  /** A time on the rider's clock, like `2026-05-09T15:05`. */
  readonly value: string;
  readonly onChange: (value: string) => void;
};

type TimesProps = WhenProps & {
  readonly now: string;
  /** Someone tapped a time, instead of going through them with the arrow keys. */
  readonly onTap?: (() => void) | undefined;
};

/** Beside the calendar where there is room, and a row below it on a phone. */
const Times = ({ value, now, onChange, onTap }: TimesProps): JSX.Element => {
  const name = useId();
  const list = useRef<HTMLDivElement>(null);
  // The chosen time in the middle, but not again when it changes, because then it is under the finger already.
  useLayoutEffect(() => {
    const box = list.current;
    const chosen = box?.querySelector<HTMLElement>('label:has(:checked)');
    if (box !== null && chosen !== null && chosen !== undefined) {
      box.scrollTo({
        left: chosen.offsetLeft - (box.clientWidth - chosen.offsetWidth) / 2,
        top: chosen.offsetTop - (box.clientHeight - chosen.offsetHeight) / 2,
      });
    }
  }, []);
  return (
    <fieldset className="relative min-w-0 border-line max-[479px]:border-t min-[480px]:w-26 min-[480px]:border-l">
      <legend className="sr-only">Time</legend>
      <div
        ref={list}
        className="no-scrollbar relative flex gap-1 overflow-auto overscroll-contain p-3 min-[480px]:absolute min-[480px]:inset-0 min-[480px]:flex-col"
      >
        {timesOn(value, now).map((clock) => (
          <label
            key={clock}
            className="press numbers relative grid h-10 shrink-0 cursor-pointer place-items-center rounded-xl px-3.5 text-[0.9375rem] hover:bg-tint has-checked:bg-primary has-checked:font-bold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              className="absolute inset-0 cursor-pointer appearance-none rounded-xl outline-none"
              checked={clock === clockOf(value)}
              onChange={() => {
                onChange(atClock(value, clock));
              }}
              onClick={(event) => {
                if (event.detail > 0) {
                  onTap?.();
                }
              }}
            />
            {atClock(value, clock) === now ? 'Now' : clock}
          </label>
        ))}
      </div>
    </fieldset>
  );
};

/** A day and a time, in one card. */
export const WhenPicker = ({
  value,
  onChange,
  onTap,
}: WhenProps & Pick<TimesProps, 'onTap'>): JSX.Element => {
  const [now] = useState(() => new Date());
  const day = new Date(value);
  return (
    <div className="flex max-[479px]:flex-col">
      <div className="min-w-0 flex-1 p-3">
        <Calendar
          mode="single"
          required
          selected={day}
          defaultMonth={day < now ? now : day}
          startMonth={now}
          disabled={{ before: now }}
          onSelect={(next) => {
            onChange(onDay(value, next, toLocalTime(now)));
          }}
        />
      </div>
      <Times
        key={value.slice(0, 10)}
        value={value}
        now={toLocalTime(now)}
        onChange={onChange}
        onTap={onTap}
      />
    </div>
  );
};

/** A field that opens the calendar. */
export const WhenField = ({
  label,
  value,
  onChange,
}: WhenProps & { readonly label: string }): JSX.Element => {
  const id = useId();
  const popover = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <span id={`${id}-label`} className="mb-2 block text-[0.9375rem] font-bold">
        {label}
      </span>
      <button
        type="button"
        id={`${id}-value`}
        aria-labelledby={`${id}-label ${id}-value`}
        popoverTarget={id}
        className="numbers flex h-13 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-[inset_0_0_0_1px_#cfd7d1] aria-expanded:shadow-chosen"
        aria-expanded={open}
      >
        <CalendarDays className="size-5 text-primary" aria-hidden />
        <span className="flex-1">{formatStart(toOffsetTime(new Date(value)))}</span>
        <ChevronDown className="size-5 text-muted" aria-hidden />
      </button>
      <dialog
        ref={popover}
        id={id}
        popover="auto"
        aria-label={label}
        className="menu anchored w-[min(27.5rem,calc(100vw-2.5rem))] overflow-hidden rounded-3xl bg-white text-ink shadow-float"
        onBeforeToggle={(event) => {
          setOpen(event.newState === 'open');
        }}
      >
        {/* A new one each time, so that it opens at the chosen day and time. */}
        <WhenPicker
          key={String(open)}
          value={value}
          onChange={onChange}
          onTap={() => {
            popover.current?.hidePopover();
          }}
        />
      </dialog>
    </div>
  );
};

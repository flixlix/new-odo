import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { ComponentProps, JSX } from 'react';
import { DayPicker } from 'react-day-picker';

const CHEVRON = { down: ChevronDown, left: ChevronLeft, right: ChevronRight, up: ChevronUp };

const Chevron = ({
  orientation = 'left',
}: {
  readonly orientation?: keyof typeof CHEVRON | undefined;
}): JSX.Element => {
  const Icon = CHEVRON[orientation];
  return <Icon className="size-5" aria-hidden />;
};

const STEP =
  'press pointer-events-auto grid size-(--cell) place-items-center rounded-full hover:bg-ink/5 aria-disabled:pointer-events-none aria-disabled:opacity-30';

/** The calendar of shadcn/ui in the colours of odo. React DayPicker does the dates and the keys. */
export const Calendar = (props: ComponentProps<typeof DayPicker>): JSX.Element => (
  <DayPicker
    showOutsideDays
    fixedWeeks
    weekStartsOn={1}
    className="[--cell:2.25rem] min-[480px]:[--cell:2.5rem]"
    components={{ Chevron }}
    classNames={{
      button_next: STEP,
      button_previous: STEP,
      caption_label: 'font-bold',
      day: 'group h-(--cell) flex-1 p-px text-center',
      day_button:
        'press numbers size-full rounded-xl text-[0.9375rem] not-group-data-selected:hover:bg-tint not-group-data-selected:group-data-today:bg-recess group-data-today:font-bold not-group-data-selected:group-data-outside:text-muted group-data-disabled:pointer-events-none group-data-disabled:bg-transparent group-data-disabled:text-ink/30 group-data-selected:bg-primary group-data-selected:font-bold group-data-selected:text-white',
      month: 'space-y-2',
      month_caption: 'flex h-(--cell) items-center justify-center',
      month_grid: 'w-full border-collapse',
      months: 'relative',
      nav: 'pointer-events-none absolute inset-x-0 top-0 z-1 flex justify-between',
      week: 'flex',
      weekday: 'flex-1 pb-1.5 text-[0.8125rem] font-medium text-muted',
      weekdays: 'flex',
    }}
    {...props}
  />
);

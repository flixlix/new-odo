import { Check } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, JSX, ReactNode } from 'react';

import { abrupt } from '#web/lib/motion.ts';

declare module 'react' {
  // Merging into React's own declaration only works with an interface.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface CSSProperties {
    /** Where a slider stands, from 0 to 1. */
    '--at'?: number;
    /** How many segments share a row. */
    '--of'?: number;
    /** The colour around the ride that the map shows. */
    '--ring'?: string;
  }
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** A round button that floats over the map. */
export const RoundButton = ({
  label,
  tone = 'light',
  className = '',
  children,
  ...rest
}: ButtonProps & { readonly label: string; readonly tone?: 'light' | 'primary' }): JSX.Element => (
  <button
    type="button"
    aria-label={label}
    className={`press grid size-12 shrink-0 place-items-center rounded-full shadow-float disabled:opacity-60 ${
      tone === 'primary' ? 'bg-primary text-white hover:bg-deep' : 'bg-white text-ink hover:bg-canvas'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export const Spinner = (): JSX.Element => (
  <output
    aria-label="Loading"
    className="block size-4.5 shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current"
  />
);

export const Button = ({
  tone = 'primary',
  className = '',
  busy = false,
  disabled = false,
  children,
  ...rest
}: ButtonProps & {
  readonly tone?: 'primary' | 'quiet' | 'danger';
  readonly busy?: boolean;
}): JSX.Element => {
  const look = {
    danger: 'bg-danger text-white hover:bg-[#b0322b]',
    primary: 'bg-primary text-white hover:bg-deep',
    quiet: 'bg-tint text-deep hover:bg-[#d2eadf]',
  }[tone];
  return (
    <button
      type="button"
      disabled={busy || disabled}
      aria-busy={busy}
      className={`press flex h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-[1.0625rem] font-bold ${busy ? '' : 'disabled:opacity-60'} ${look} ${className}`}
      {...rest}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
};

/** A button for the way out, which should not compete with the main one. */
export const TextButton = ({
  tone = 'muted',
  className = '',
  children,
  ...rest
}: ButtonProps & { readonly tone?: 'danger' | 'muted' | 'primary' }): JSX.Element => {
  const look = { danger: 'text-danger', muted: 'text-muted', primary: 'text-primary' }[tone];
  return (
    <button
      type="button"
      className={`press mx-auto flex min-h-11 items-center gap-2 rounded-full px-4 font-bold hover:bg-ink/5 ${look} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export type Option<Value extends string> = {
  readonly value: Value;
  readonly label: string;
  readonly hint?: string;
  readonly icon?: LucideIcon;
};

const FOCUS =
  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary';

type OneProps<Value extends string> = {
  readonly name: string;
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly options: readonly Option<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
};

const Legend = ({
  hidden,
  children,
}: {
  readonly hidden: boolean;
  readonly children: string;
}): JSX.Element => (
  <legend className={hidden ? 'sr-only' : 'mb-2.5 text-[0.9375rem] font-bold'}>{children}</legend>
);

/** Keeps the room that its words need when they are bold, so that choosing them moves nothing. */
export const Steady = ({ children }: { readonly children: string }): JSX.Element => (
  <span className="steady" data-words={children}>
    {children}
  </span>
);

/** The white part of a row of equal segments. It slides to the chosen one, or jumps there after a key. */
export const Knob = ({
  at,
  of,
  className = 'bg-white shadow-knob',
}: {
  /** Which segment is chosen, or -1 for none. */
  readonly at: number;
  readonly of: number;
  readonly className?: string;
}): JSX.Element => (
  <span
    className={`knob ${className} ${at < 0 ? 'opacity-0' : ''}`}
    style={{
      '--of': of,
      translate: `${Math.max(0, at) * 100}% 0`,
      ...(abrupt() ? { transitionDuration: '0ms' } : {}),
    }}
    aria-hidden
  />
);

/** One of a few steps on the same scale, a radio group underneath. */
export const Segmented = <Value extends string>({
  name,
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: OneProps<Value>): JSX.Element => (
  <fieldset>
    <Legend hidden={hideLabel}>{label}</Legend>
    <div className="segments bg-recess">
      <Knob at={options.findIndex((option) => option.value === value)} of={options.length} />
      {options.map((option) => (
        <label
          key={option.value}
          className={`flex min-h-10 cursor-pointer items-center justify-center rounded-full px-2 text-[0.9375rem] text-muted transition-colors duration-150 hover:text-ink has-checked:font-bold has-checked:text-ink ${FOCUS}`}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option.value === value}
            onChange={() => {
              onChange(option.value);
            }}
          />
          <Steady>{option.label}</Steady>
        </label>
      ))}
    </div>
  </fieldset>
);

type ManyProps<Value extends string> = {
  readonly name: string;
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly options: readonly Option<Value>[];
  readonly values: readonly Value[];
  readonly multiple?: boolean;
  readonly onChange: (values: Value[]) => void;
};

const picked = <Value extends string>(values: readonly Value[], value: Value, multiple: boolean): Value[] => {
  if (!multiple) {
    return [value];
  }
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
};

const CHOSEN = 'has-checked:bg-tint has-checked:text-deep has-checked:shadow-chosen';

/** Short answers side by side, as wide as their words. */
export const Chips = <Value extends string>({
  name,
  label,
  hideLabel = false,
  options,
  values,
  multiple = false,
  onChange,
}: ManyProps<Value>): JSX.Element => (
  <fieldset>
    <Legend hidden={hideLabel}>{label}</Legend>
    <div className="flex flex-wrap gap-2">
      {options.map(({ icon: Icon, label: text, value }) => (
        <label
          key={value}
          className={`press flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-[1rem] shadow-card hover:bg-tint/50 ${CHOSEN} ${FOCUS}`}
        >
          <input
            type={multiple ? 'checkbox' : 'radio'}
            name={name}
            className="sr-only"
            checked={values.includes(value)}
            onChange={() => {
              onChange(picked(values, value, multiple));
            }}
          />
          {Icon === undefined ? null : <Icon className="size-4.5" aria-hidden />}
          {text}
        </label>
      ))}
    </div>
  </fieldset>
);

/** Answers that need a sentence, one below the other. */
export const Rows = <Value extends string>({
  name,
  label,
  hideLabel = false,
  options,
  values,
  multiple = false,
  onChange,
}: ManyProps<Value>): JSX.Element => (
  <fieldset>
    <Legend hidden={hideLabel}>{label}</Legend>
    <div className="grid gap-2">
      {options.map(({ icon: Icon, hint, label: text, value }) => (
        <label
          key={value}
          className={`press group flex min-h-14 cursor-pointer items-center gap-3.5 rounded-[1.25rem] bg-white px-4 py-2.5 leading-tight shadow-card hover:bg-tint/50 has-checked:bg-tint has-checked:shadow-chosen ${FOCUS}`}
        >
          <input
            type={multiple ? 'checkbox' : 'radio'}
            name={name}
            className="sr-only"
            checked={values.includes(value)}
            onChange={() => {
              onChange(picked(values, value, multiple));
            }}
          />
          {Icon === undefined ? null : <Icon className="size-5.5 shrink-0 text-primary" aria-hidden />}
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{text}</span>
            {hint === undefined ? null : (
              <span className="mt-0.5 block text-[0.875rem] text-muted">{hint}</span>
            )}
          </span>
          <span
            className="grid size-6 shrink-0 place-items-center rounded-full text-transparent shadow-[inset_0_0_0_1.5px_#c3ccc6] group-has-checked:bg-primary group-has-checked:text-white group-has-checked:shadow-none"
            aria-hidden
          >
            <Check className="size-4" strokeWidth={3} />
          </span>
        </label>
      ))}
    </div>
  </fieldset>
);

/** Something that is on or off. */
export const Switch = ({
  label,
  hint,
  on,
  onChange,
}: {
  readonly label: string;
  readonly hint: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}): JSX.Element => (
  <label
    className={`card flex min-h-14 cursor-pointer items-center gap-4 rounded-[1.25rem]! px-4 py-3 leading-tight ${FOCUS}`}
  >
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{label}</span>
      <span className="mt-0.5 block text-[0.875rem] text-muted">{hint}</span>
    </span>
    <input
      type="checkbox"
      role="switch"
      className="peer sr-only"
      checked={on}
      aria-checked={on}
      onChange={(event) => {
        onChange(event.currentTarget.checked);
      }}
    />
    <span
      className="h-8 w-13 shrink-0 rounded-full bg-[#c3ccc6] p-0.5 transition-colors duration-200 peer-checked:bg-primary *:transition-transform *:duration-200 *:ease-swift motion-reduce:*:transition-none peer-checked:*:translate-x-5"
      aria-hidden
    >
      <span className="block size-7 rounded-full bg-white shadow-knob" />
    </span>
  </label>
);

type SliderProps = {
  readonly label: string;
  readonly shown: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly onChange: (value: number) => void;
};

export const Slider = ({ label, shown, min, max, step, value, onChange }: SliderProps): JSX.Element => (
  <label className="block">
    <span className="flex items-baseline justify-between">
      <span className="text-[0.9375rem] font-bold">{label}</span>
      <span className="numbers text-xl font-bold tracking-[-0.01em]" aria-hidden>
        {shown}
      </span>
    </span>
    <input
      type="range"
      aria-valuetext={shown}
      className="slider"
      style={{ '--at': (value - min) / (max - min) }}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => {
        onChange(event.currentTarget.valueAsNumber);
      }}
    />
  </label>
);

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { readonly label: string };

export const Field = ({ label, ...rest }: FieldProps): JSX.Element => (
  <label className="block">
    <span className="mb-2 block text-[0.9375rem] font-bold">{label}</span>
    <input
      className="h-13 w-full rounded-2xl bg-white px-4 font-medium shadow-[inset_0_0_0_1px_#cfd7d1] outline-none placeholder:text-[#7a8680] focus:shadow-chosen"
      {...rest}
    />
  </label>
);

export const Problem = ({ children }: { readonly children: ReactNode }): JSX.Element => (
  <p role="alert" className="rounded-2xl bg-[#fbeae8] px-4 py-3 text-[0.9375rem] text-danger">
    {children}
  </p>
);

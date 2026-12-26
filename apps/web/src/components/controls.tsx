import type { ButtonHTMLAttributes, JSX, ReactNode } from 'react';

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
      tone === 'primary' ? 'bg-primary text-white' : 'bg-white text-ink'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export const Spinner = (): JSX.Element => (
  <output
    aria-label="Loading"
    className="block size-5 animate-spin rounded-full border-[2.5px] border-current border-t-transparent"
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
    danger: 'bg-danger text-white',
    primary: 'bg-primary text-white',
    quiet: 'bg-tint text-primary',
  }[tone];
  return (
    <button
      type="button"
      disabled={busy || disabled}
      aria-busy={busy}
      className={`press flex h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-[17px] font-bold disabled:opacity-60 ${look} ${className}`}
      {...rest}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
};

export type Option<Value extends string> = {
  readonly value: Value;
  readonly label: string;
  readonly hint?: string;
  readonly icon?: ReactNode;
};

type SegmentedProps<Value extends string> = {
  readonly name: string;
  readonly label: string;
  readonly options: readonly Option<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
};

/** The two-way switch above charts, a radio group underneath. */
export const Segmented = <Value extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: SegmentedProps<Value>): JSX.Element => (
  <fieldset className="flex rounded-full bg-[#eef3f1] p-1">
    <legend className="sr-only">{label}</legend>
    {options.map((option) => (
      <label
        key={option.value}
        className="flex-1 cursor-pointer rounded-full px-3 py-2 text-center text-[15px] text-muted transition-colors duration-150 has-checked:bg-white has-checked:font-bold has-checked:text-ink has-checked:shadow-[0_1px_3px_rgb(26_26_26/0.12)] has-focus-visible:outline-2 has-focus-visible:outline-primary"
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
        {option.label}
      </label>
    ))}
  </fieldset>
);

type ChoicesProps<Value extends string> = {
  readonly name: string;
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly options: readonly Option<Value>[];
  readonly values: readonly Value[];
  readonly multiple?: boolean;
  readonly columns?: string;
  readonly onChange: (values: Value[]) => void;
};

/** Cards to pick one or several from. */
export const Choices = <Value extends string>({
  name,
  label,
  hideLabel = false,
  options,
  values,
  multiple = false,
  columns = 'grid-cols-2',
  onChange,
}: ChoicesProps<Value>): JSX.Element => {
  const pick = (value: Value): void => {
    if (!multiple) {
      onChange([value]);
    } else if (values.includes(value)) {
      onChange(values.filter((entry) => entry !== value));
    } else {
      onChange([...values, value]);
    }
  };
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-2 text-[15px] font-bold'}>{label}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className="press flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 border-line bg-white px-4 py-3 leading-tight has-checked:border-primary has-checked:bg-tint has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              className="sr-only"
              checked={values.includes(option.value)}
              onChange={() => {
                pick(option.value);
              }}
            />
            {option.icon}
            <span className="min-w-0">
              <span className="block">{option.label}</span>
              {option.hint === undefined ? null : (
                <span className="mt-0.5 block text-sm font-normal text-muted">{option.hint}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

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
    <span className="mb-2 flex items-baseline justify-between">
      <span className="text-[15px] font-bold">{label}</span>
      <span className="numbers text-lg" aria-hidden>
        {shown}
      </span>
    </span>
    <input
      type="range"
      aria-valuetext={shown}
      className="h-8 w-full accent-primary"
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
    <span className="mb-1.5 block text-[15px] font-bold">{label}</span>
    <input
      className="h-13 w-full rounded-2xl border-2 border-line bg-white px-4 font-medium placeholder:text-[#8b9692]"
      {...rest}
    />
  </label>
);

export const Problem = ({ children }: { readonly children: ReactNode }): JSX.Element => (
  <p role="alert" className="rounded-2xl bg-[#fbeae8] px-4 py-3 text-[15px] text-danger">
    {children}
  </p>
);

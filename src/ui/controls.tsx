// Basic controls: Button, IconButton, Chip, SegmentedControl, Slider, Toggle.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';

type ButtonVariant = 'default' | 'primary' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  block?: boolean;
  icon?: ReactNode;
}

export function Button({ variant = 'default', size = 'md', block, icon, className, children, type = 'button', ...rest }: ButtonProps) {
  const classes = ['btn', variant !== 'default' && `btn--${variant}`, size === 'lg' && 'btn--lg', block && 'btn--block', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={classes} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name (also shown as tooltip). */
  label: string;
  on?: boolean;
}

export function IconButton({ label, on, className, children, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={['btn', 'icon-btn', on && 'is-on', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  selected: boolean;
  color?: string;
  loading?: boolean;
}

/** Toggle chip (like the green/red toggle buttons of the Unity app). */
export function Chip({ selected, color, loading, children, style, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      className="chip"
      aria-pressed={selected}
      style={{ ...(color ? ({ '--chip-color': color } as CSSProperties) : null), ...style }}
      {...rest}
    >
      {loading ? <span className="spinner spinner--sm" /> : <span className="chip__dot" />}
      {children}
    </button>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  /** Why it is disabled (shown as tooltip / screen-reader text). */
  reason?: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  label: string;
  scroll?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({ value, options, onChange, label, scroll, className }: SegmentedControlProps<T>) {
  return (
    <div role="tablist" aria-label={label} className={['seg', scroll && 'seg--scroll', className].filter(Boolean).join(' ')}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          disabled={option.disabled}
          title={option.reason}
          className={['seg__opt', option.value === value && 'is-on'].filter(Boolean).join(' ')}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface SliderProps {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => ReactNode;
  ticks?: ReactNode[];
  hint?: ReactNode;
}

export function Slider({ label, value, min, max, step = 1, onChange, format, ticks, hint }: SliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <label className="field">
      <span className="field__head">
        <span>{label}</span>
        <span className="field__value">{format ? format(value) : value}</span>
      </span>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {ticks && (
        <span className="ticks" aria-hidden="true">
          {ticks.map((tick, i) => (
            <span key={i}>{tick}</span>
          ))}
        </span>
      )}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

export interface ToggleProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

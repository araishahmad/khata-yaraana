import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ChevronDown, CircleAlert } from 'lucide-react';
import { cx, sanitizeMoneyInput } from '../lib/format';

// The look every text field, select and date field shares. Height, side padding and
// text size are added per control below, so two classes never fight over them (which
// made some fields render at the wrong size). `appearance-none` drops iOS Safari's own
// field styling so every field looks and measures the same.
const fieldBase =
  'block w-full min-w-0 appearance-none rounded-lg border border-line-strong bg-paper text-ink ' +
  'shadow-[inset_0_1px_2px_rgb(22_53_47/0.04)] transition-[border-color,box-shadow,background-color] duration-200 ' +
  'hover:border-forest/40 focus:border-brass focus:bg-paper focus:outline-none focus:ring-4 focus:ring-brass/20 ' +
  'aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15 ' +
  'disabled:cursor-not-allowed disabled:border-line disabled:bg-ivory disabled:text-ink-muted';
// Always 16px: anything smaller makes iOS Safari zoom the page when a field is tapped,
// and an iPhone turned sideways is as wide as a small tablet, so no breakpoint is safe.
const fieldText = 'text-base';

/** A standard 48px field. */
export const inputClasses = cx(fieldBase, fieldText, 'h-12 px-4');

/** Side padding, unless the caller sets its own (e.g. room for a show-password button). */
const sidePadding = (className = '') =>
  cx(!/(^|\s)(px|pl)-/.test(className) && 'pl-4', !/(^|\s)(px|pr)-/.test(className) && 'pr-4');

interface FieldProps {
  label: string;
  htmlFor: string;
  error?: string | null;
  hint?: ReactNode;
  optional?: boolean;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, error, hint, optional, aside, children, className }: FieldProps) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
          {label}
          {optional && <span className="font-normal text-ink-muted"> (optional)</span>}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1.5 flex items-start gap-1.5 text-sm text-danger animate-fade-in">
          <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-[0.8rem] text-ink-muted">{hint}</p>
      )}
    </div>
  );
}

/** Wires aria-invalid / aria-describedby for an input shown inside a Field. */
export const errorProps = (id: string, error?: string | null) =>
  error ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {};

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className, ...rest },
  ref
) {
  return <input ref={ref} className={cx(fieldBase, fieldText, 'h-12', sidePadding(className), className)} {...rest} />;
});

interface MoneyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'size'> {
  value: string;
  onValueChange: (value: string) => void;
  compact?: boolean;
}

/** Text field for rupee amounts: no spinner arrows, no scroll-wheel changes, at most 2 decimals. */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { value, onValueChange, compact, className, ...rest },
  ref
) {
  return (
    <div className={cx('relative', className)}>
      <span
        aria-hidden
        className={cx(
          'pointer-events-none absolute top-1/2 -translate-y-1/2 font-semibold text-ink-muted',
          compact ? 'left-3 text-xs' : 'left-4 text-sm'
        )}
      >
        Rs
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          const next = sanitizeMoneyInput(event.target.value);
          if (next !== null) onValueChange(next);
        }}
        className={cx(
          fieldBase,
          'tabular-nums',
          compact ? cx(fieldText, 'h-11 pl-9 pr-3 text-right') : cx(fieldText, 'h-12 pl-11 pr-4')
        )}
        {...rest}
      />
    </div>
  );
});

export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function SelectInput(
  { className, children, ...rest },
  ref
) {
  return (
    <div className={cx('group relative', className)}>
      <select ref={ref} className={cx(fieldBase, fieldText, 'h-12 cursor-pointer pl-4 pr-10')} {...rest}>
        {children}
      </select>
      <ChevronDown
        size={18}
        aria-hidden
        className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted transition-colors group-focus-within:text-brass-ink"
      />
    </div>
  );
});

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm font-medium text-danger animate-dialog-in">
      <CircleAlert size={18} className="mt-px shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

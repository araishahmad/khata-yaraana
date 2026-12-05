import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cx } from '../lib/format';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'dangerGhost'
  | 'heroSolid'
  | 'heroGhost';
type ButtonSize = 'sm' | 'md' | 'lg';
/** Small hover flourish for the leading icon. */
type IconMotion = 'rotate' | 'nudge' | 'lift';

const base =
  'group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg border font-semibold tracking-[-0.01em] ' +
  'transition-[background-color,border-color,color,box-shadow,translate,scale] duration-250 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ' +
  'not-disabled:active:scale-[0.97] not-disabled:active:duration-100 disabled:cursor-not-allowed';

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[0.95rem]',
};

const variants: Record<ButtonVariant, string> = {
  primary:
    'border-forest bg-forest text-paper shadow-[0_1px_0_rgb(255_255_255/0.08)_inset] not-disabled:hover:-translate-y-px not-disabled:hover:border-brass not-disabled:hover:bg-brass not-disabled:hover:text-forest not-disabled:hover:shadow-brass',
  secondary:
    'border-line-strong bg-paper text-forest not-disabled:hover:-translate-y-px not-disabled:hover:border-brass not-disabled:hover:bg-brass-soft not-disabled:hover:shadow-card',
  ghost: 'border-transparent bg-transparent text-forest not-disabled:hover:bg-brass-soft',
  danger:
    'border-danger bg-danger text-paper not-disabled:hover:-translate-y-px not-disabled:hover:border-danger-strong not-disabled:hover:bg-danger-strong not-disabled:hover:shadow-[0_10px_24px_-10px_rgb(166_58_44/0.6)]',
  dangerGhost: 'border-transparent bg-transparent text-danger not-disabled:hover:bg-danger-soft',
  heroSolid:
    'border-paper bg-paper text-forest not-disabled:hover:-translate-y-px not-disabled:hover:border-brass not-disabled:hover:bg-brass not-disabled:hover:shadow-brass',
  heroGhost:
    'border-paper/25 bg-paper/10 text-paper backdrop-blur-sm not-disabled:hover:-translate-y-px not-disabled:hover:border-brass not-disabled:hover:bg-brass not-disabled:hover:text-forest',
};

// Disabled buttons stay legible (solid muted surface) instead of fading to low contrast.
const disabledStyles: Record<ButtonVariant, string> = {
  primary: 'border-disabled bg-disabled text-ink-muted',
  danger: 'border-disabled bg-disabled text-ink-muted',
  secondary: 'border-line bg-ivory text-ink-muted',
  ghost: 'text-ink-muted',
  dangerGhost: 'text-ink-muted',
  heroSolid: 'opacity-60',
  heroGhost: 'opacity-60',
};

const iconMotions: Record<IconMotion, string> = {
  rotate: 'group-hover/btn:rotate-90',
  nudge: 'group-hover/btn:translate-x-0.5',
  lift: 'group-hover/btn:-translate-y-px',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
  state: { disabled?: boolean; loading?: boolean } = {}
) {
  return cx(
    base,
    sizes[size],
    variants[variant],
    state.disabled && !state.loading && disabledStyles[variant],
    state.loading && 'cursor-progress',
    className
  );
}

function ButtonIcon({ icon: Icon, size, motion }: { icon: LucideIcon; size: ButtonSize; motion?: IconMotion }) {
  return (
    <Icon
      size={size === 'sm' ? 16 : 18}
      aria-hidden
      className={cx('shrink-0 transition-[rotate,translate] duration-300', motion && iconMotions[motion])}
    />
  );
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconMotion?: IconMotion;
  children?: ReactNode;
}

interface ButtonProps extends CommonProps, ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size = 'md', icon, iconMotion, loading = false, disabled, className, children, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className, { disabled, loading })}
      {...rest}
    >
      {loading ? (
        <LoaderCircle size={size === 'sm' ? 16 : 18} className="shrink-0 animate-spin" aria-hidden />
      ) : (
        icon && <ButtonIcon icon={icon} size={size} motion={iconMotion} />
      )}
      {children}
    </button>
  );
});

interface ButtonLinkProps extends CommonProps, AnchorHTMLAttributes<HTMLAnchorElement> {}

export function ButtonLink({ variant, size = 'md', icon, iconMotion, className, children, ...rest }: ButtonLinkProps) {
  return (
    <a className={buttonClasses(variant, size, className)} {...rest}>
      {icon && <ButtonIcon icon={icon} size={size} motion={iconMotion} />}
      {children}
    </a>
  );
}

type IconTone = 'default' | 'danger' | 'onDark';

const iconTones: Record<IconTone, string> = {
  default: 'text-ink-muted not-disabled:hover:bg-brass-soft not-disabled:hover:text-forest',
  danger: 'text-ink-muted not-disabled:hover:bg-danger-soft not-disabled:hover:text-danger',
  onDark: 'text-paper/85 not-disabled:hover:bg-paper/15 not-disabled:hover:text-paper',
};

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: LucideIcon;
  tone?: IconTone;
}

export function IconButton({ label, icon: Icon, tone = 'default', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'group/icon inline-flex size-10 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,scale]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass',
        'not-disabled:active:scale-90 disabled:cursor-not-allowed disabled:opacity-40',
        iconTones[tone],
        className
      )}
      {...rest}
    >
      <Icon size={18} aria-hidden className="transition-transform duration-300 group-hover/icon:scale-110" />
    </button>
  );
}

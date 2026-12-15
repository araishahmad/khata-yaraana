import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx, initials } from '../lib/format';
import { useCountUp, useInView } from '../lib/motion';

interface CardProps {
  className?: string;
  children: ReactNode;
  as?: 'section' | 'div' | 'article';
  style?: CSSProperties;
}

export function Card({ className, children, as: Tag = 'section', style }: CardProps) {
  return (
    <Tag style={style} className={cx('rounded-2xl border border-line bg-paper shadow-card', className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, icon: Icon, action, id }: { title: string; icon?: LucideIcon; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 id={id} className="heading flex items-center gap-3 text-[1.35rem] text-ink">
        {Icon && (
          <span className="flex size-8 items-center justify-center rounded-lg bg-brass-soft text-brass-ink">
            <Icon size={16} aria-hidden />
          </span>
        )}
        {title}
      </h2>
      {action}
    </div>
  );
}

const avatarSizes = { xs: 'size-8 text-xs', sm: 'size-9 text-[0.8rem]', md: 'size-10 text-sm', lg: 'size-20 text-2xl' };

export function Avatar({
  name,
  size = 'md',
  tone = 'forest',
  className,
}: {
  name: string;
  size?: keyof typeof avatarSizes;
  tone?: 'forest' | 'paper' | 'muted';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold tracking-tight transition-colors duration-300',
        avatarSizes[size],
        tone === 'forest' && 'bg-forest text-paper shadow-[inset_0_-2px_0_rgb(0_0_0/0.15)]',
        tone === 'paper' && 'bg-paper text-forest',
        tone === 'muted' && 'bg-[#e3e0d6] text-ink-muted',
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <span className="flex -space-x-2" aria-hidden>
      {shown.map((name) => (
        <Avatar key={name} name={name} size="xs" className="ring-2 ring-paper" />
      ))}
      {extra > 0 && (
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-brass-soft text-xs font-bold text-brass-ink ring-2 ring-paper">
          +{extra}
        </span>
      )}
    </span>
  );
}

/**
 * A number that counts up the first time it scrolls into view and glides to new
 * values when data changes. Screen readers get the final value only.
 */
export function AnimatedNumber({ value, format }: { value: number; format: (value: number) => string }) {
  // Start as soon as any part is on screen, so a visible number never sits at zero.
  const [ref, inView] = useInView<HTMLSpanElement>('0px');
  const shown = useCountUp(value, inView);
  return (
    // The final value is laid out invisibly underneath, so the space is right from the
    // start and nothing around the number wraps or moves while it counts.
    <span ref={ref} className="relative inline-grid">
      <span aria-hidden className="invisible col-start-1 row-start-1 tabular-nums">
        {format(value)}
      </span>
      <span aria-hidden className="col-start-1 row-start-1 tabular-nums">
        {format(shown)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: number;
  format: (value: number) => string;
  hint?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

export function StatCard({ icon: Icon, label, value, format, hint, style, className }: StatCardProps) {
  return (
    <Card as="div" style={style} className={cx('@container relative h-full overflow-hidden p-4 sm:p-6', className)}>
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brass via-brass-light to-brass/30" />
      <div className="flex min-h-10 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brass-soft text-forest sm:size-10">
          <Icon size={18} aria-hidden />
        </span>
        <span className="text-sm font-semibold leading-5 text-ink-muted">{label}</span>
      </div>
      {/* Sized to fit the card (see .stat-value) so long amounts shrink instead of wrapping. */}
      <p className="stat-value mt-3 whitespace-nowrap font-bold tracking-tight text-ink" style={{ '--chars': format(value).length } as CSSProperties}>
        <AnimatedNumber value={value} format={format} />
      </p>
      {hint && <p className="mt-1 text-[0.8rem] text-ink-muted">{hint}</p>}
    </Card>
  );
}

type PillTone = 'positive' | 'negative' | 'neutral' | 'brass';

const pillTones: Record<PillTone, string> = {
  positive: 'bg-positive-soft text-positive ring-positive/15',
  negative: 'bg-danger-soft text-danger ring-danger/15',
  neutral: 'bg-[#ebe8df] text-ink-muted ring-line',
  brass: 'bg-brass-soft text-brass-ink ring-brass/25',
};

export function Pill({ tone, children, className }: { tone: PillTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.8rem] font-bold tabular-nums ring-1 ring-inset',
        pillTones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  compact,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center text-center', compact ? 'py-6' : 'px-6 py-14 sm:py-16')}>
      <span className="mb-4 rounded-full animate-pop">
        <span
          className={cx(
            'flex items-center justify-center rounded-full border border-brass/35 bg-brass-soft text-forest',
            !compact && 'animate-halo',
            compact ? 'size-11' : 'size-16'
          )}
        >
          <Icon size={compact ? 20 : 28} aria-hidden />
        </span>
      </span>
      <h3 className={cx('heading text-ink', compact ? 'text-lg' : 'text-2xl')}>{title}</h3>
      {children && <p className="mt-2 max-w-sm text-[0.95rem] leading-relaxed text-ink-muted">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Dark or light foreground, whichever reads better on the given hex background. */
export function readableOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const toLinear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.3 ? '#16352f' : '#fffdf8';
}

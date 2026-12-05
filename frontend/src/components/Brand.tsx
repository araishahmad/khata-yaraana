import { cx } from '../lib/format';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden className={cx('size-8', className)}>
      <circle cx="16" cy="16" r="15" />
      <rect x="9.6" y="8.8" width="6" height="14.4" rx="3" />
      <rect x="16.4" y="8.8" width="6" height="14.4" rx="3" />
    </svg>
  );
}

/** "KhataYaarana" wordmark. `light` is for dark (forest) backgrounds. */
export function BrandLockup({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cx('flex items-center gap-3 text-base font-bold tracking-[-0.03em]', light ? 'text-paper' : 'text-forest', className)}>
      <BrandMark className={light ? 'text-brass-light' : 'text-forest'} />
      <span>
        Khata<span className={light ? 'text-brass-light' : 'text-brass-ink'}>Yaarana</span>
      </span>
    </span>
  );
}

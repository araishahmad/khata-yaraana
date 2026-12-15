import { useEffect, useState } from 'react';
import { Check, Copy, type LucideIcon } from 'lucide-react';
import { copyText } from '../lib/invite';
import { Button } from './Button';

/** Copies `text`; the label briefly turns into a tick and `doneLabel`. */
export function CopyButton({
  text,
  label,
  doneLabel,
  icon = Copy,
  variant = 'primary',
  size = 'md',
  className,
  'aria-label': ariaLabel,
}: {
  text: string;
  label: string;
  doneLabel: string;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** Fuller name for screen readers, e.g. "Copy Meezan Bank IBAN". */
  'aria-label'?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      variant={variant}
      size={size}
      icon={copied ? Check : icon}
      onClick={async () => setCopied(await copyText(text))}
      className={className}
      aria-label={copied ? undefined : ariaLabel}
    >
      <span aria-live="polite">{copied ? doneLabel : label}</span>
    </Button>
  );
}

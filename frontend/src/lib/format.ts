const moneyFormat = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compactFormat = new Intl.NumberFormat('en-PK', { notation: 'compact', maximumFractionDigits: 1 });
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayMonthYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatMoney = (amount: number) => `Rs ${moneyFormat.format(Math.abs(amount) < 0.005 ? 0 : amount)}`;

export function formatSignedMoney(amount: number) {
  if (Math.abs(amount) < 0.005) return formatMoney(0);
  return `${amount > 0 ? '+' : '−'}Rs ${moneyFormat.format(Math.abs(amount))}`;
}

export const formatCompact = (amount: number) => compactFormat.format(amount);

/** Parse a YYYY-MM-DD calendar date as a local date (no timezone shift). */
export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** "20 Feb" for this year, "20 Feb 2025" otherwise. */
export function formatDate(value: string | Date) {
  const date = typeof value === 'string' ? (value.length === 10 ? parseDateOnly(value) : new Date(value)) : value;
  return date.getFullYear() === new Date().getFullYear() ? dayMonth.format(date) : dayMonthYear.format(date);
}

export const formatShortDate = (value: string, withYear = false) =>
  (withYear ? dayMonthYear : dayMonth).format(parseDateOnly(value));

/** Today's date in the user's timezone, as YYYY-MM-DD. */
export function todayISO() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const letters = parts.length === 1 ? parts[0].slice(0, 1) : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const plural = (count: number, word: string, pluralWord = `${word}s`) =>
  `${count} ${count === 1 ? word : pluralWord}`;

/**
 * Keeps a money text field to digits with at most one point and two decimals.
 * Returns null when the keystroke should be rejected.
 */
export function sanitizeMoneyInput(raw: string): string | null {
  const value = raw.replace(/,/g, '').trim();
  return /^\d{0,9}(\.\d{0,2})?$/.test(value) ? value : null;
}

export function parseMoney(value: string): number {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
}

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

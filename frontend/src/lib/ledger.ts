// Balance and settlement math, in integer paisa so splits always add up exactly.
// Mirrors backend/lib/ledger.js; keep the two in step.
import type { Expense, Settlement, Transfer } from './types';

export const toCents = (value: number) => Math.round(value * 100);
export const fromCents = (cents: number) => cents / 100;

/** Equal split of `amount` over `members`, leftover paisa going to the first few people. */
export function equalShares(amount: number, members: string[]): Record<string, number> {
  const total = toCents(amount);
  const count = members.length;
  if (count === 0) return {};
  const base = Math.floor(total / count);
  return Object.fromEntries(members.map((member, i) => [member, fromCents(base + (i < total % count ? 1 : 0))]));
}

export function shareOf(expense: Expense, member: string): number {
  if (!expense.splitAmong.includes(member)) return 0;
  if (expense.splitMethod === 'custom' && expense.customAmounts) {
    return expense.customAmounts[member] ?? 0;
  }
  return equalShares(expense.amount, expense.splitAmong)[member] ?? 0;
}

/** Positive balance: the group owes this person. Negative: they owe the group. */
export function computeBalances(
  members: string[],
  expenses: Expense[],
  settlements: Settlement[]
): Record<string, number> {
  const cents = new Map(members.map((member) => [member, 0]));
  const adjust = (member: string, delta: number) => {
    if (cents.has(member)) cents.set(member, cents.get(member)! + delta);
  };

  for (const expense of expenses) {
    adjust(expense.paidBy, toCents(expense.amount));
    for (const member of expense.splitAmong) adjust(member, -toCents(shareOf(expense, member)));
  }
  for (const settlement of settlements) {
    adjust(settlement.from, toCents(settlement.amount));
    adjust(settlement.to, -toCents(settlement.amount));
  }
  return Object.fromEntries([...cents].map(([member, value]) => [member, fromCents(value)]));
}

/** Fewest-transfers plan that brings every balance back to zero. */
export function suggestTransfers(balances: Record<string, number>): Transfer[] {
  const debtors: { person: string; cents: number }[] = [];
  const creditors: { person: string; cents: number }[] = [];
  for (const [person, balance] of Object.entries(balances)) {
    const cents = toCents(balance);
    if (cents < 0) debtors.push({ person, cents: -cents });
    else if (cents > 0) creditors.push({ person, cents });
  }
  debtors.sort((a, b) => b.cents - a.cents);
  creditors.sort((a, b) => b.cents - a.cents);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const cents = Math.min(debtors[i].cents, creditors[j].cents);
    transfers.push({ from: debtors[i].person, to: creditors[j].person, amount: fromCents(cents) });
    debtors[i].cents -= cents;
    creditors[j].cents -= cents;
    if (debtors[i].cents === 0) i++;
    if (creditors[j].cents === 0) j++;
  }
  return transfers;
}

export function sumAmounts(items: { amount: number }[]): number {
  return fromCents(items.reduce((sum, item) => sum + toCents(item.amount), 0));
}

/** Members who appear on an expense or settlement and therefore can't be removed. */
export function membersInUse(expenses: Expense[], settlements: Settlement[]): Set<string> {
  const used = new Set<string>();
  for (const expense of expenses) {
    used.add(expense.paidBy);
    expense.splitAmong.forEach((member) => used.add(member));
  }
  for (const settlement of settlements) {
    used.add(settlement.from);
    used.add(settlement.to);
  }
  return used;
}

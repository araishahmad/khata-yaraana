// Balance and settlement math. All arithmetic is done in integer paisa (cents)
// so splits like Rs 100 / 3 always add back up to exactly Rs 100.
// Operates on serialized (plain) expenses and settlements.

const toCents = (value) => Math.round(Number(value) * 100);
const fromCents = (cents) => cents / 100;

function shareCents(expense, member) {
  const index = expense.splitAmong.indexOf(member);
  if (index < 0) return 0;

  if (expense.splitMethod === 'custom' && expense.customAmounts) {
    return toCents(expense.customAmounts[member] || 0);
  }

  const total = toCents(expense.amount);
  const count = expense.splitAmong.length;
  const base = Math.floor(total / count);
  // Spread leftover paisa over the first few people, one each.
  return base + (index < total % count ? 1 : 0);
}

function computeBalanceCents(members, expenses, settlements = []) {
  const balances = new Map(members.map((member) => [member, 0]));
  const adjust = (member, delta) => {
    if (balances.has(member)) balances.set(member, balances.get(member) + delta);
  };

  for (const expense of expenses) {
    adjust(expense.paidBy, toCents(expense.amount));
    for (const member of expense.splitAmong) adjust(member, -shareCents(expense, member));
  }
  for (const settlement of settlements) {
    adjust(settlement.from, toCents(settlement.amount));
    adjust(settlement.to, -toCents(settlement.amount));
  }
  return balances;
}

function suggestSettlementCents(balanceCents) {
  const debtors = [];
  const creditors = [];
  for (const [person, cents] of balanceCents) {
    if (cents < 0) debtors.push({ person, cents: -cents });
    else if (cents > 0) creditors.push({ person, cents });
  }
  debtors.sort((a, b) => b.cents - a.cents);
  creditors.sort((a, b) => b.cents - a.cents);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const cents = Math.min(debtors[i].cents, creditors[j].cents);
    transfers.push({ from: debtors[i].person, to: creditors[j].person, cents });
    debtors[i].cents -= cents;
    creditors[j].cents -= cents;
    if (debtors[i].cents === 0) i++;
    if (creditors[j].cents === 0) j++;
  }
  return transfers;
}

function summarizeGroup(members, expenses, settlements) {
  const balanceCents = computeBalanceCents(members, expenses, settlements);
  return {
    balances: Object.fromEntries([...balanceCents].map(([m, c]) => [m, fromCents(c)])),
    settlements: suggestSettlementCents(balanceCents).map(({ from, to, cents }) => ({
      from,
      to,
      amount: fromCents(cents),
    })),
  };
}

module.exports = { toCents, fromCents, shareCents, computeBalanceCents, suggestSettlementCents, summarizeGroup };

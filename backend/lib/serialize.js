// Convert Mongoose documents into the plain JSON shapes the frontend expects.

const id = (value) => (value == null ? null : String(value));
const dateOnly = (value) => (value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : null);

const serializePaymentMethods = (methods) =>
  (methods ?? []).map((m) => ({
    id: id(m._id),
    type: m.type,
    provider: m.provider,
    accountTitle: m.accountTitle,
    accountNumber: m.accountNumber,
  }));

function serializeUser(user) {
  return {
    id: id(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    paymentMethods: serializePaymentMethods(user.paymentMethods),
  };
}

/**
 * The member name the owner most likely is: their full name, else their first
 * name, else any other word of their name ("Ali" for "Muhammad Ali Raza").
 */
function ownerMemberOf(members, ownerName) {
  const full = String(ownerName ?? '').trim().toLowerCase();
  if (!full) return null;
  const words = full.split(/\s+/);
  const lower = (m) => m.toLowerCase();
  return (
    members.find((m) => lower(m) === full) ??
    members.find((m) => lower(m) === words[0]) ??
    members.find((m) => words.includes(lower(m))) ??
    null
  );
}

/**
 * Group as seen by `viewerId`. Expects createdBy and participants.user to be
 * populated with names and payment methods (see withPeople in lib/access.js).
 * Only ever sent to the group's owner and the people who joined it, so payment
 * details reach exactly the people someone shares a group with.
 */
function serializeGroup(group, viewerId) {
  const owner = group.createdBy && typeof group.createdBy === 'object' && 'name' in group.createdBy ? group.createdBy : null;
  const ownerId = id(owner ? owner._id : group.createdBy);
  const viewer = String(viewerId);
  const ownerMember = ownerMemberOf(group.members, owner?.name);
  const participants = (group.participants ?? []).map((p) => ({
    userId: id(p.user?._id ?? p.user),
    name: p.user?.name ?? 'Former member',
    member: p.member,
    role: 'member',
    joinedAt: p.joinedAt,
    paymentMethods: serializePaymentMethods(p.user?.paymentMethods),
  }));
  const role = ownerId === viewer ? 'owner' : 'member';

  return {
    id: id(group._id),
    name: group.name,
    members: [...group.members],
    createdAt: group.createdAt,
    updatedAt: group.updatedAt || group.createdAt,
    role,
    inviteCode: group.inviteCode ?? null,
    owner: { id: ownerId, name: owner?.name ?? '' },
    people: [
      {
        userId: ownerId,
        name: owner?.name ?? '',
        member: ownerMember,
        role: 'owner',
        joinedAt: group.createdAt,
        paymentMethods: serializePaymentMethods(owner?.paymentMethods),
      },
      ...participants,
    ],
    myMember: role === 'owner' ? ownerMember : participants.find((p) => p.userId === viewer)?.member ?? null,
  };
}

// Custom shares are stored as [{ member, amount }] because Mongoose map keys cannot
// contain "." (names like "M. Ali"). Expenses saved by older versions use a map.
function readCustomAmounts(expense) {
  if (expense.customShares && expense.customShares.length > 0) {
    return Object.fromEntries(expense.customShares.map((share) => [share.member, share.amount]));
  }
  const legacy = expense.customAmounts;
  if (!legacy) return null;
  const entries = legacy instanceof Map ? [...legacy.entries()] : Object.entries(legacy);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function serializeExpense(expense) {
  const customAmounts = readCustomAmounts(expense);
  return {
    id: id(expense._id),
    groupId: id(expense.groupId),
    title: expense.title,
    amount: expense.amount,
    paidBy: expense.paidBy,
    date: dateOnly(expense.date),
    splitAmong: [...expense.splitAmong],
    splitMethod: expense.splitMethod === 'custom' && customAmounts ? 'custom' : 'equal',
    customAmounts: expense.splitMethod === 'custom' ? customAmounts : null,
    category: expense.category || 'Other',
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt || expense.createdAt,
  };
}

function serializeSettlement(settlement) {
  return {
    id: id(settlement._id),
    groupId: id(settlement.groupId),
    from: settlement.from,
    to: settlement.to,
    amount: settlement.amount,
    settledAt: settlement.settledAt,
  };
}

module.exports = { serializeUser, serializeGroup, serializeExpense, serializeSettlement, ownerMemberOf };

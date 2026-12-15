const { HttpError } = require('../middleware/errors');
const { CATEGORIES } = require('../models/schemas');

const LIMITS = {
  userName: 60,
  groupName: 60,
  memberName: 40,
  members: 50,
  title: 120,
  maxAmount: 100_000_000,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireString(value, label, max) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `${label} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new HttpError(400, `${label} must be ${max} characters or fewer`);
  }
  return trimmed;
}

function parseEmail(value) {
  const email = requireString(value, 'Email', 254).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new HttpError(400, 'Enter a valid email address');
  return email;
}

function parsePassword(value, label = 'Password') {
  if (typeof value !== 'string' || value.length < 6) {
    throw new HttpError(400, `${label} must be at least 6 characters`);
  }
  if (value.length > 128) throw new HttpError(400, `${label} must be 128 characters or fewer`);
  return value;
}

function parseMembers(value) {
  if (!Array.isArray(value)) throw new HttpError(400, 'Members must be a list of names');
  const members = [];
  const seen = new Set();
  for (const raw of value) {
    const name = requireString(raw, 'Member name', LIMITS.memberName);
    const key = name.toLowerCase();
    if (seen.has(key)) throw new HttpError(400, `${name} is listed more than once`);
    seen.add(key);
    members.push(name);
  }
  if (members.length === 0) throw new HttpError(400, 'Add at least one member');
  if (members.length > LIMITS.members) throw new HttpError(400, `A group can have at most ${LIMITS.members} members`);
  return members;
}

function parseAmount(value, label = 'Amount') {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) {
    throw new HttpError(400, `${label} must be a number`);
  }
  const rounded = Math.round(number * 100) / 100;
  if (rounded <= 0) throw new HttpError(400, `${label} must be greater than zero`);
  if (rounded > LIMITS.maxAmount) throw new HttpError(400, `${label} is too large`);
  return rounded;
}

function parseDate(value) {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  if (!match) throw new HttpError(400, 'Date must be in YYYY-MM-DD format');
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new HttpError(400, 'Date is not a real calendar date');
  }
  return date;
}

function categorizeExpense(title) {
  const text = title.toLowerCase();
  const rules = [
    ['Groceries', ['grocery', 'groceries', 'vegetable', 'fruit', 'milk', 'sabzi']],
    ['Food', ['food', 'dinner', 'lunch', 'breakfast', 'pizza', 'restaurant', 'chai', 'biryani']],
    ['Housing', ['rent', 'hostel', 'apartment']],
    ['Utilities', ['bill', 'electricity', 'gas', 'water', 'internet', 'wifi']],
    ['Transport', ['transport', 'uber', 'careem', 'taxi', 'fuel', 'petrol', 'bus']],
    ['Travel', ['hotel', 'trip', 'flight', 'travel', 'ticket']],
    ['Entertainment', ['movie', 'cinema', 'game', 'concert', 'entertainment']],
    ['Shopping', ['shopping', 'clothes', 'mall']],
  ];
  const match = rules.find(([, words]) => words.some((word) => text.includes(word)));
  return match ? match[0] : 'Other';
}

function parseExpense(body, group) {
  const members = group.members;
  const title = requireString(body.title, 'Title', LIMITS.title);
  const amount = parseAmount(body.amount);
  const date = parseDate(body.date);

  const paidBy = requireString(body.paidBy, 'Paid by', LIMITS.memberName);
  if (!members.includes(paidBy)) throw new HttpError(400, `${paidBy} is not a member of this group`);

  if (!Array.isArray(body.splitAmong) || body.splitAmong.length === 0) {
    throw new HttpError(400, 'Choose at least one person to split with');
  }
  const splitAmong = [...new Set(body.splitAmong)];
  for (const member of splitAmong) {
    if (typeof member !== 'string' || !members.includes(member)) {
      throw new HttpError(400, `${member} is not a member of this group`);
    }
  }

  const splitMethod = body.splitMethod === 'custom' ? 'custom' : 'equal';
  let customShares;
  if (splitMethod === 'custom') {
    const raw = body.customAmounts;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new HttpError(400, 'Custom amounts are required for a custom split');
    }
    let totalCents = 0;
    customShares = splitAmong.map((member) => {
      const value = Object.prototype.hasOwnProperty.call(raw, member) ? Number(raw[member]) : 0;
      if (!Number.isFinite(value) || value < 0) {
        throw new HttpError(400, `Share for ${member} must be zero or more`);
      }
      const cents = Math.round(value * 100);
      totalCents += cents;
      return { member, amount: cents / 100 };
    });
    if (totalCents !== Math.round(amount * 100)) {
      throw new HttpError(
        400,
        `Custom shares add up to Rs ${(totalCents / 100).toFixed(2)} but the expense is Rs ${amount.toFixed(2)}`
      );
    }
  }

  const category = CATEGORIES.includes(body.category) ? body.category : categorizeExpense(title);
  return { title, amount, paidBy, date, splitAmong, splitMethod, customShares, category };
}


// --- Payment details ------------------------------------------------------------
// Keep in step with frontend/src/lib/payment.ts.

const PAYMENT_LIMITS = { methods: 5, provider: 60, accountTitle: 60 };

/** ISO 13616 check: move the first four characters to the end, letters to numbers, mod 97 must be 1. */
function ibanChecksumOk(iban) {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const value = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** "PK36 SCBL-0000…" or "0123-4567890-01" -> "PK36SCBL0000…" / "0123456789001". Throws if not valid. */
function parseBankAccountNumber(value) {
  const raw = requireString(value, 'Account number or IBAN', 60);
  const compact = raw.replace(/[\s-]/g, '').toUpperCase();
  if (/^[A-Z]{2}/.test(compact)) {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) throw new HttpError(400, 'That IBAN doesn’t look right. Check it and try again');
    if (compact.startsWith('PK') && compact.length !== 24) throw new HttpError(400, 'A Pakistani IBAN has 24 characters (PK + 22)');
    if (!ibanChecksumOk(compact)) throw new HttpError(400, 'That IBAN has a typo (its check digits don’t match). Check it and try again');
    return compact;
  }
  if (!/^\d{6,30}$/.test(compact)) throw new HttpError(400, 'Enter the account number (digits only) or the IBAN');
  return compact;
}

/** "+92 300 1234567" or "0300-1234567" -> "03001234567". Throws if not a Pakistani mobile number. */
function parseWalletNumber(value) {
  const raw = requireString(value, 'Mobile number', 30);
  let digits = raw.replace(/[\s()-]/g, '');
  if (digits.startsWith('+92')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('0092')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('92') && digits.length === 12) digits = '0' + digits.slice(2);
  if (!/^03\d{9}$/.test(digits)) throw new HttpError(400, 'Enter the wallet’s mobile number, like 0300 1234567');
  return digits;
}

/** The full, ordered list of someone's payment methods (the first is their preferred one). */
function parsePaymentMethods(value) {
  if (!Array.isArray(value)) throw new HttpError(400, 'Payment details must be a list');
  // Payment details are required, so the last one can be replaced but not removed.
  if (value.length === 0) throw new HttpError(400, 'Keep at least one bank account or mobile wallet');
  if (value.length > PAYMENT_LIMITS.methods) {
    throw new HttpError(400, `You can add up to ${PAYMENT_LIMITS.methods} accounts and wallets`);
  }
  const seen = new Set();
  const seenIds = new Set();
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new HttpError(400, 'Invalid payment details');
    const type = item.type;
    if (type !== 'bank' && type !== 'wallet') throw new HttpError(400, 'Choose a bank account or a mobile wallet');
    const provider = requireString(item.provider, type === 'bank' ? 'Bank name' : 'Wallet', PAYMENT_LIMITS.provider);
    const accountTitle = requireString(item.accountTitle, 'Account title', PAYMENT_LIMITS.accountTitle);
    const accountNumber = type === 'bank' ? parseBankAccountNumber(item.accountNumber) : parseWalletNumber(item.accountNumber);
    const key = `${type}:${accountNumber}`;
    if (seen.has(key)) throw new HttpError(400, 'That account is already in your list');
    seen.add(key);
    const method = { type, provider, accountTitle, accountNumber };
    // Keep the id of an existing entry so it stays the same across edits (new ones get a fresh id).
    if (typeof item.id === 'string' && /^[a-f0-9]{24}$/i.test(item.id) && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      method._id = item.id;
    }
    return method;
  });
}

module.exports = {
  LIMITS,
  PAYMENT_LIMITS,
  requireString,
  parseEmail,
  parsePassword,
  parseMembers,
  parseAmount,
  parseExpense,
  parsePaymentMethods,
};

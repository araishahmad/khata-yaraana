// Bank accounts and mobile wallets people can be paid to.
// The rules mirror backend/lib/validate.js; keep the two in step.
import type { Group, PaymentMethod, PaymentType, Person } from './types';

export const MAX_PAYMENT_METHODS = 5;

/** Wallets offered in the form; anything else can be typed in as "Other". */
export const WALLETS = ['JazzCash', 'Easypaisa'] as const;

/** Suggestions for the bank name field (any name can be typed). */
export const BANKS = [
  'Allied Bank',
  'Askari Bank',
  'Bank Al Habib',
  'Bank Alfalah',
  'BankIslami',
  'Bank of Khyber',
  'Bank of Punjab',
  'Dubai Islamic Bank',
  'Faysal Bank',
  'Habib Bank Limited (HBL)',
  'Habib Metropolitan Bank',
  'JS Bank',
  'MCB Bank',
  'MCB Islamic Bank',
  'Meezan Bank',
  'National Bank of Pakistan',
  'NayaPay',
  'SadaPay',
  'Silkbank',
  'Sindh Bank',
  'Soneri Bank',
  'Standard Chartered',
  'United Bank Limited (UBL)',
];

const compactBankNumber = (value: string) => value.replace(/[\s-]/g, '').toUpperCase();
export const isIban = (accountNumber: string) => /^[A-Z]{2}\d{2}/.test(compactBankNumber(accountNumber));

/** ISO 13616 check: move the first four characters to the end, letters to numbers, mod 97 must be 1. */
function ibanChecksumOk(iban: string) {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const value = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** The number as it is saved (no spaces), or the reason it can't be. */
export function checkAccountNumber(type: PaymentType, raw: string): { value: string; error: null } | { value: null; error: string } {
  const fail = (error: string) => ({ value: null, error });
  if (type === 'wallet') {
    let digits = raw.trim().replace(/[\s()-]/g, '');
    if (!digits) return fail('Enter the wallet’s mobile number');
    if (digits.startsWith('+92')) digits = '0' + digits.slice(3);
    else if (digits.startsWith('0092')) digits = '0' + digits.slice(4);
    else if (digits.startsWith('92') && digits.length === 12) digits = '0' + digits.slice(2);
    return /^03\d{9}$/.test(digits) ? { value: digits, error: null } : fail('Enter the wallet’s mobile number, like 0300 1234567');
  }
  const compact = compactBankNumber(raw.trim());
  if (!compact) return fail('Enter the account number or IBAN');
  if (/^[A-Z]{2}/.test(compact)) {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return fail('That IBAN doesn’t look right. Check it and try again');
    if (compact.startsWith('PK') && compact.length !== 24) return fail(`A Pakistani IBAN has 24 characters (PK + 22); this one has ${compact.length}`);
    if (!ibanChecksumOk(compact)) return fail('That IBAN has a typo (its check digits don’t match). Check it and try again');
    return { value: compact, error: null };
  }
  return /^\d{6,30}$/.test(compact) ? { value: compact, error: null } : fail('Enter the account number (digits only) or the IBAN');
}

/** Easy to read and read out: IBANs and account numbers in groups of four, wallets as 0300 1234567. */
export function formatAccountNumber(method: Pick<PaymentMethod, 'type' | 'accountNumber'>) {
  const number = method.accountNumber;
  if (method.type === 'wallet') return number.length === 11 ? `${number.slice(0, 4)} ${number.slice(4)}` : number;
  return number.replace(/(.{4})(?=.)/g, '$1 ');
}

/** "•••• 6702", for compact summaries. */
export const maskedNumber = (accountNumber: string) => `•••• ${accountNumber.slice(-4)}`;

/** What the number is called: "IBAN", "Account number" or "Mobile number". */
export const numberLabel = (method: Pick<PaymentMethod, 'type' | 'accountNumber'>) =>
  method.type === 'wallet' ? 'Mobile number' : isIban(method.accountNumber) ? 'IBAN' : 'Account number';

/**
 * The account (if any) behind a member name in a group, with their payment methods.
 * Members who are just a name, with no account, have none.
 */
export function payeeOf(group: Group, member: string): { person: Person | null; methods: PaymentMethod[] } {
  const person = group.people.find((p) => p.member === member) ?? null;
  return { person, methods: person?.paymentMethods ?? [] };
}

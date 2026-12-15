const mongoose = require('mongoose');

const CATEGORIES = [
  'Food',
  'Groceries',
  'Housing',
  'Utilities',
  'Transport',
  'Travel',
  'Entertainment',
  'Shopping',
  'Other',
];

// Where someone can be paid: a bank account (number or IBAN) or a mobile wallet
// (JazzCash, Easypaisa, ...). Shown to the people they share a group with, so those
// who owe them know where to send the money. Validated in lib/validate.js.
const paymentMethodSchema = new mongoose.Schema({
  type: { type: String, enum: ['bank', 'wallet'], required: true },
  // Bank name, or the wallet's name.
  provider: { type: String, required: true, trim: true },
  // Name the account is registered in.
  accountTitle: { type: String, required: true, trim: true },
  // Account number or IBAN (no spaces), or the wallet's mobile number (03XXXXXXXXX).
  accountNumber: { type: String, required: true, trim: true },
});

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    phone: { type: String, trim: true, default: '' },
    // In the owner's order; the first one is their preferred way to be paid.
    paymentMethods: { type: [paymentMethodSchema], default: [] },
  },
  { timestamps: true }
);

// One row per account that has asked to reset its password. Holds the hashed
// 6-digit code plus the counters that throttle resends and wrong guesses. A used,
// expired or locked-out code keeps its row (with expiresAt in the past) so the
// resend limits survive; MongoDB deletes the row itself an hour after the first send.
const passwordResetSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  otpHash: { type: String, required: true },
  // When the current code stops working.
  expiresAt: { type: Date, required: true },
  // Wrong or right submissions made against the current code.
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
  // Codes sent since windowStartedAt (the first send of the current hour).
  sendsInWindow: { type: Number, default: 1 },
  windowStartedAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
});
passwordResetSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

// A person (account) who joined someone else's group through its invite code,
// and which of the group's member names they are.
const participantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    member: { type: String, required: true, trim: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    members: [{ type: String, required: true, trim: true }],
    // The owner: the only one who can edit, delete or reset the invite code.
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Secret code behind the group's share link. Resetting it invalidates old links.
    inviteCode: { type: String, unique: true, sparse: true },
    participants: { type: [participantSchema], default: [] },
  },
  { timestamps: true }
);

groupSchema.index({ 'participants.user': 1 });

const expenseSchema = new mongoose.Schema(
  {
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidBy: { type: String, required: true },
    date: { type: Date, required: true },
    splitAmong: [{ type: String, required: true }],
    splitMethod: { type: String, enum: ['equal', 'custom'], default: 'equal' },
    // Per-person amounts for custom splits. An array (not a Map) so names may contain ".".
    customShares: {
      type: [{ _id: false, member: { type: String, required: true }, amount: { type: Number, required: true, min: 0 } }],
      default: undefined,
    },
    // Legacy storage for custom splits; read-only, cleared whenever an expense is saved.
    customAmounts: { type: Map, of: Number, default: undefined },
    category: { type: String, enum: CATEGORIES, default: 'Other' },
    // Not required: expenses written by the previous server have no creator recorded.
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

expenseSchema.index({ groupId: 1, date: -1 });

const settlementSchema = new mongoose.Schema(
  {
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    settledAt: { type: Date, default: Date.now },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = {
  CATEGORIES,
  User: mongoose.model('User', userSchema),
  PasswordReset: mongoose.model('PasswordReset', passwordResetSchema),
  Group: mongoose.model('Group', groupSchema),
  Expense: mongoose.model('Expense', expenseSchema),
  Settlement: mongoose.model('Settlement', settlementSchema),
};

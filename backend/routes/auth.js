const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { User, PasswordReset } = require('../models/schemas');
const authMiddleware = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { jwtSecret, jwtAlgorithm, jwtExpiresIn, isProduction } = require('../config/env');
const { serializeUser } = require('../lib/serialize');
const { LIMITS, requireString, parseEmail, parsePassword, parsePaymentMethods } = require('../lib/validate');
const mailer = require('../lib/mailer');
const { generateOtp, hashOtp, otpMatches } = require('../lib/otp');

const router = express.Router();

// Per-IP limits against password guessing and email flooding. Kept generous because
// many people can share one IP (mobile networks, offices, hostels).
const limitReached = (message) => (req, res) => res.status(429).json({ success: false, error: message });
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  skipSuccessfulRequests: true, // only failed sign-ins count
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitReached('Too many failed sign-in attempts. Please wait 15 minutes and try again.'),
});
const accountLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20, // shared by sign-up, forgot-password and reset-password
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitReached('Too many requests. Please wait 15 minutes and try again.'),
});

const RESET = {
  otpMinutes: 10, // how long an emailed code works
  maxAttempts: 5, // submissions allowed per code, right or wrong
  resendCooldownMs: 60_000, // minimum gap between two codes for one account
  maxSendsPerHour: 5, // codes per account per hour
  windowMs: 60 * 60_000,
};

const issueToken = (user) =>
  jwt.sign({ userId: String(user._id) }, jwtSecret, { algorithm: jwtAlgorithm, expiresIn: jwtExpiresIn });

// Case-insensitive match: accounts created by the previous server kept the
// capitalisation the user typed, while new accounts are stored lowercase.
const findByEmail = (email) => User.findOne({ email }).collation({ locale: 'en', strength: 2 });

async function assertEmailAvailable(email, exceptUserId) {
  const existing = await findByEmail(email);
  if (existing && String(existing._id) !== String(exceptUserId)) {
    throw new HttpError(409, 'An account with this email already exists');
  }
}

// POST /api/auth/signup
router.post('/signup', accountLimiter, async (req, res) => {
  const name = requireString(req.body.name, 'Name', LIMITS.userName);
  const email = parseEmail(req.body.email);
  const password = parsePassword(req.body.password);
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';

  await assertEmailAvailable(email);
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 10), phone });

  res.status(201).json({ success: true, token: issueToken(user), user: serializeUser(user) });
});

// POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    throw new HttpError(400, 'Enter your email and password');
  }

  const user = await findByEmail(email.trim().toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, 'Incorrect email or password');
  }

  res.json({ success: true, token: issueToken(user), user: serializeUser(user) });
});

// GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(401, 'Your account no longer exists. Please sign in again.');
  res.json({ success: true, user: serializeUser(user) });
});

// PUT /api/auth/me — update name, email, phone and (with the current password) the password.
router.put('/me', authMiddleware, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(401, 'Your account no longer exists. Please sign in again.');

  const { name, email, phone, currentPassword, newPassword } = req.body;

  if (name !== undefined) user.name = requireString(name, 'Name', LIMITS.userName);
  if (email !== undefined) {
    const nextEmail = parseEmail(email);
    if (nextEmail !== user.email) {
      await assertEmailAvailable(nextEmail, user._id);
      user.email = nextEmail;
    }
  }
  if (phone !== undefined) user.phone = typeof phone === 'string' ? phone.trim().slice(0, 30) : '';

  if (newPassword) {
    parsePassword(newPassword, 'New password');
    if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.password))) {
      throw new HttpError(400, 'Your current password is incorrect');
    }
    user.password = await bcrypt.hash(newPassword, 10);
  }

  await user.save();
  res.json({ success: true, user: serializeUser(user) });
});

// PUT /api/auth/me/payment-methods  { paymentMethods: [...] }
// Replaces your bank accounts and wallets with this list, in this order (the first is
// your preferred one). The people you share a group with see them next to "Settle up".
router.put('/me/payment-methods', authMiddleware, async (req, res) => {
  const paymentMethods = parsePaymentMethods(req.body.paymentMethods);
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(401, 'Your account no longer exists. Please sign in again.');
  user.paymentMethods = paymentMethods;
  await user.save();
  res.json({ success: true, user: serializeUser(user) });
});

/**
 * Saves a fresh code for the account, unless a limit says to hold back (resent
 * too soon, too many this hour, or a parallel request got there first).
 * Returns whether the code was stored and should be emailed.
 */
async function storeResetCode(userId, otp, now) {
  const fresh = {
    otpHash: hashOtp(userId, otp),
    expiresAt: new Date(now.getTime() + RESET.otpMinutes * 60_000),
    attempts: 0,
    lastSentAt: now,
  };
  const existing = await PasswordReset.findOne({ user: userId });

  if (!existing) {
    try {
      await PasswordReset.create({
        user: userId,
        ...fresh,
        sendsInWindow: 1,
        windowStartedAt: now,
        purgeAt: new Date(now.getTime() + RESET.windowMs),
      });
      return true;
    } catch (error) {
      if (error.code === 11000) return false; // a parallel request created the row first
      throw error;
    }
  }

  if (now - existing.lastSentAt < RESET.resendCooldownMs) return false;
  const windowOpen = now - existing.windowStartedAt < RESET.windowMs;
  if (windowOpen && existing.sendsInWindow >= RESET.maxSendsPerHour) return false;

  const window = windowOpen
    ? { sendsInWindow: existing.sendsInWindow + 1, windowStartedAt: existing.windowStartedAt, purgeAt: existing.purgeAt }
    : { sendsInWindow: 1, windowStartedAt: now, purgeAt: new Date(now.getTime() + RESET.windowMs) };

  // Matching on the lastSentAt we just read lets only one of several parallel requests win.
  const updated = await PasswordReset.findOneAndUpdate(
    { _id: existing._id, lastSentAt: existing.lastSentAt },
    { $set: { ...fresh, ...window } }
  );
  return Boolean(updated);
}

// POST /api/auth/forgot-password — emails a 6-digit code if an account has this email.
// The answer is always the same, so it can't be used to find out who has an account.
router.post('/forgot-password', accountLimiter, async (req, res) => {
  const email = parseEmail(req.body.email);
  const reply = {
    success: true,
    message: `If an account exists for that email, a 6-digit code is on its way. It expires in ${RESET.otpMinutes} minutes.`,
  };

  // Depends only on server settings, not on the account, so it reveals nothing about who has one.
  if (!mailer.isConfigured() && isProduction) {
    console.error('Password reset requested, but SMTP is not configured (set SMTP_HOST, SMTP_USER and SMTP_PASS).');
    throw new HttpError(503, "Password reset isn't available right now. Please try again later.");
  }

  const user = await findByEmail(email);
  if (!user) return res.json(reply);

  const otp = generateOtp();
  if (!(await storeResetCode(user._id, otp, new Date()))) return res.json(reply);

  const delivery = mailer.isConfigured()
    ? mailer.sendPasswordResetOtp({ to: user.email, name: user.name, otp, minutes: RESET.otpMinutes })
    : Promise.resolve(console.log(`[dev] Password reset code for ${user.email}: ${otp} (SMTP is not configured, so no email was sent)`));
  // Not awaited: a slow mail server must not make "account exists" answers slower than "no account" ones.
  delivery.catch((error) => console.error(`Could not email the password reset code to ${user.email}:`, error.message));

  res.json(reply);
});

// POST /api/auth/reset-password — sets a new password when the emailed code is right.
router.post('/reset-password', accountLimiter, async (req, res) => {
  const email = parseEmail(req.body.email);
  const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
  if (!/^\d{6}$/.test(otp)) throw new HttpError(400, 'Enter the 6-digit code from your email');
  const password = parsePassword(req.body.password, 'New password');

  // One message for every failure, so it doesn't reveal which emails have accounts.
  const rejected = () => new HttpError(400, 'That code is incorrect or has expired. Request a new one.');

  const user = await findByEmail(email);
  if (!user) throw rejected();

  // Count this attempt before checking the code, so parallel guesses can't get past the limit.
  const reset = await PasswordReset.findOneAndUpdate({ user: user._id }, { $inc: { attempts: 1 } }, { new: true });
  const now = new Date();
  if (!reset || reset.expiresAt <= now || reset.attempts > RESET.maxAttempts) throw rejected();
  if (!otpMatches(user._id, otp, reset.otpHash)) throw rejected();

  // Single use: only one request can turn the code from live to spent.
  const spent = await PasswordReset.findOneAndUpdate(
    { _id: reset._id, expiresAt: { $gt: now } },
    { $set: { expiresAt: new Date(0) } }
  );
  if (!spent) throw rejected();

  user.password = await bcrypt.hash(password, 10);
  await user.save();

  res.json({ success: true, message: 'Your password has been updated. Sign in with your new password.' });
});

module.exports = router;

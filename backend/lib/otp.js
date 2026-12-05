const crypto = require('crypto');
const { jwtSecret } = require('../config/env');

/** A random 6-digit code, zero-padded ("004217"), drawn with a cryptographic RNG. */
const generateOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * Keyed hash of a code. Only this is stored, so a leaked database does not reveal
 * live codes. The key is the server secret and the user id is mixed in, so the
 * hash can't be precomputed offline or reused between accounts.
 */
const hashOtp = (userId, otp) =>
  crypto.createHmac('sha256', jwtSecret).update(`password-reset:${userId}:${otp}`).digest('hex');

/** Constant-time comparison of a submitted code against a stored hash. */
function otpMatches(userId, otp, storedHash) {
  const a = Buffer.from(hashOtp(userId, otp), 'hex');
  const b = Buffer.from(String(storedHash), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { generateOtp, hashOtp, otpMatches };

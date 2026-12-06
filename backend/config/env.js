require('dotenv').config({ quiet: true });

const PLACEHOLDER_SECRET = 'replace-with-a-long-random-string';
const MIN_SECRET_LENGTH = 32;

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret === PLACEHOLDER_SECRET || jwtSecret.length < MIN_SECRET_LENGTH) {
  console.error(
    [
      `JWT_SECRET is missing or too weak (it must be a random value of at least ${MIN_SECRET_LENGTH} characters).`,
      'Set it in backend/.env. Generate one with:',
      `  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`,
    ].join('\n')
  );
  process.exit(1);
}

// `TRUST_PROXY` tells Express which proxies may set X-Forwarded-For, so req.ip
// (used by the rate limits) is the visitor's address and not the proxy's.
// "loopback" trusts only a reverse proxy on the same machine (nginx, Caddy, ...).
// Use "false" when nothing sits in front of the app, or a hop count / subnet otherwise.
const parseTrustProxy = (value) => {
  if (value === undefined || value.trim() === '') return 'loopback';
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
};

module.exports = {
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  // Only reachable from this machine by default; a reverse proxy publishes it.
  // Set HOST=0.0.0.0 only if the port must be reachable from other machines.
  host: process.env.HOST || '127.0.0.1',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  // Browser origins allowed to call the API from another site (CORS), comma separated.
  // Leave empty when the API serves the frontend itself (same origin needs no CORS).
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
  // Data from the old default database ("splitwise") can be copied over with
  // `npm run db:rename` (see scripts/rename-database.js).
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/khatayaarana',
  jwtSecret,
  jwtAlgorithm: 'HS256',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // SMTP account used to email password-reset codes. Optional: without it the
  // code is printed to the server console in development, and "forgot password"
  // is unavailable in production.
  mail: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    // true for port 465 (implicit TLS); false for 587 (STARTTLS).
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || (process.env.SMTP_USER ? `KhataYaarana <${process.env.SMTP_USER}>` : ''),
  },
};

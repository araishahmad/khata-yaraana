const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { port, host, trustProxy, corsOrigins } = require('./config/env');
const connectDatabase = require('./config/database');
const { notFound, errorHandler } = require('./middleware/errors');
const { ensureInviteCodes } = require('./lib/access');

const app = express();

// Behind a reverse proxy, take the visitor's IP from X-Forwarded-For (see config/env.js).
app.set('trust proxy', trustProxy);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // Browsers only honour HSTS over HTTPS. Not includeSubDomains: other subdomains
    // of the domain may not serve HTTPS.
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: false },
  })
);

// Cross-origin API access only for the origins listed in CORS_ORIGIN.
if (corsOrigins.length > 0) app.use(cors({ origin: corsOrigins }));

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ success: true, app: 'KhataYaarana' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/settlements', require('./routes/settlements'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/invites', require('./routes/invites'));
app.use('/api', notFound);

// Serve the production frontend build (frontend/dist) when it exists.
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
const hashedAssets = path.join(frontendDist, 'assets') + path.sep;
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(
    express.static(frontendDist, {
      setHeaders(res, filePath) {
        // Vite fingerprints everything in assets/, so those files never change;
        // index.html is checked on every load so a new deploy shows up at once.
        res.setHeader('Cache-Control', filePath.startsWith(hashedAssets) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    })
  );
}

app.use(errorHandler);

function listen() {
  return new Promise((resolve, reject) => {
    // Express 5 passes listen errors (e.g. EADDRINUSE) to this callback.
    const server = app.listen(port, host, (error) => (error ? reject(error) : resolve(server)));
  });
}

connectDatabase()
  .then(async () => {
    const added = await ensureInviteCodes();
    if (added > 0) console.log(`Created share codes for ${added} existing group(s)`);
    const server = await listen();
    console.log(`KhataYaarana API listening on http://${host}:${port}`);

    // Stop cleanly on restart/stop (systemd, PM2, Ctrl+C): finish open requests, then close the database.
    const shutdown = (signal) => {
      console.log(`${signal} received, shutting down`);
      setTimeout(() => process.exit(1), 10_000).unref();
      server.close(() => mongoose.connection.close().finally(() => process.exit(0)));
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  })
  .catch((error) => {
    const reason =
      error.code === 'EADDRINUSE'
        ? `Port ${port} on ${host} is already in use. Set a free PORT in backend/.env.`
        : error.name?.startsWith('Mongo')
          ? `MongoDB error: ${error.message}`
          : `Could not start: ${error.message}`;
    console.error(reason);
    process.exit(1);
  });

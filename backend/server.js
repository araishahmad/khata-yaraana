const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const { port } = require('./config/env');
const connectDatabase = require('./config/database');
const { notFound, errorHandler } = require('./middleware/errors');
const { ensureInviteCodes } = require('./lib/access');

const app = express();

app.use(cors());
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
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(express.static(frontendDist));
}

app.use(errorHandler);

connectDatabase()
  .then(async () => {
    const added = await ensureInviteCodes();
    if (added > 0) console.log(`Created share codes for ${added} existing group(s)`);
    app.listen(port, () => console.log(`KhataYaarana API listening on http://localhost:${port}`));
  })
  .catch((error) => {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  });

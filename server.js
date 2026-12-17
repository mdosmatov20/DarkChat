'use strict';
/** Entry point: node server.js  (see README.md for environment variables). */
const { db } = require('./db');
const { createServer } = require('./app');
const { ensureAdmin } = require('./admin');

const PORT = Number(process.env.PORT) || 3000;

(async () => {
  await ensureAdmin();
  const server = createServer();
  server.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`DarkChat listening on http://localhost:${PORT}`));

  const shutdown = () => {
    server.close(() => { try { db.close(); } catch {} process.exit(0); });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();

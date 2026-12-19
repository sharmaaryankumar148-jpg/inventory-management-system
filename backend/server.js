import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { initDatabase } from './database/init.js';
import { startLocalPostgres } from './database/localPostgres.js';

try {
  await startLocalPostgres();
  await initDatabase();
} catch (err) {
  console.error('Could not connect to PostgreSQL:', err.message || err.code);
  console.error('Check DATABASE_URL in backend/.env, then try again.');
  process.exit(1);
}

const server = app.listen(env.port, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE'
      ? `Port ${env.port} is already in use. Change PORT in backend/.env.`
      : err.message);
    process.exit(1);
  }
  console.log(`Inventory app is running at http://localhost:${env.port}`);
});

// Ctrl+C par pehle chal rahi requests poori hoti hain, phir database connections band hote hain.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => pool.end().then(() => process.exit(0)));
    server.closeIdleConnections();
  });
}

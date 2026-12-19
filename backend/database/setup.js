/**
 * npm run setup: pehli baar ka poora setup ek command me.
 * 1) .env banata hai  2) PostgreSQL start karta hai  3) tables banata hai  4) demo data daalta hai
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const envFile = new URL('../.env', import.meta.url);
if (!existsSync(envFile)) {
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const secret = randomBytes(48).toString('hex');
  writeFileSync(envFile, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log('Created .env with a random JWT secret');
}

// env.js import hote hi .env padhta hai, isliye ye imports file banne ke baad hote hain.
const { startLocalPostgres } = await import('./localPostgres.js');
const { initDatabase } = await import('./init.js');
const { pool } = await import('../config/db.js');
const { demoUserExists, seedDemoData } = await import('./seedData.js');

console.log('Starting PostgreSQL...');
await startLocalPostgres();
await initDatabase();
console.log('Database and tables are ready');

if (await demoUserExists()) {
  console.log('Demo data already exists, left unchanged (use "npm run seed" to reset it)');
} else {
  const { products, transactions } = await seedDemoData();
  console.log(`Added demo data: ${products} products, ${transactions} transactions`);
}
await pool.end();
console.log('Setup complete. Start the app with: npm start');

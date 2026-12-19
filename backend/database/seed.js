/** npm run seed: sirf demo user ka data reset karta hai, baaki users ka data safe rehta hai. */
import { pool } from '../config/db.js';
import { initDatabase } from './init.js';
import { startLocalPostgres } from './localPostgres.js';
import { seedDemoData } from './seedData.js';

await startLocalPostgres();
await initDatabase();
const { products, transactions } = await seedDemoData();
console.log(`Demo data reset: ${products} products, ${transactions} transactions`);
await pool.end();

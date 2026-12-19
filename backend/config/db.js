import pg from 'pg';
import { env } from './env.js';

// pg NUMERIC aur BIGINT ko string deta hai. API me number chahiye, isliye yahin convert karte hain.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

// Pool = pehle se khule connections ka set. Har request par naya connection kholna slow hota hai.
export const pool = new pg.Pool({
  connectionString: env.databaseUrl.href,
  max: 10,
  connectionTimeoutMillis: 5000,
  options: `-c timezone=${env.timezone}`,
});

// Idle connection toot jaye to server crash na ho, sirf log ho.
pool.on('error', (err) => console.error('Idle database connection lost:', err.message));

export const query = (text, params) => pool.query(text, params);

/**
 * Kaam ko ek database transaction me chalata hai.
 * Sab sahi raha to COMMIT, beech me kahin bhi error aaya to ROLLBACK (kuch bhi save nahi hota).
 */
export async function withTransaction(work) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch((rollbackErr) => { broken = rollbackErr; });
    throw err;
  } finally {
    // Agar rollback bhi fail hua to connection kharab hai, use pool me wapas mat daalo.
    client.release(broken);
  }
}

import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';

/** Database na ho to banao. CREATE DATABASE ke liye default `postgres` database se connect karna padta hai. */
async function ensureDatabase() {
  const adminUrl = new URL(env.databaseUrl);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: adminUrl.href });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [env.databaseName]);
    if (!rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(env.databaseName)}`);
  } finally {
    await client.end();
  }
}

/** Database + tables + indexes ready karta hai. Baar-baar chalana safe hai. */
export async function initDatabase() {
  await ensureDatabase();
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}

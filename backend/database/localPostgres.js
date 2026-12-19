/**
 * Project ke andar wala PostgreSQL server sambhalta hai.
 * Binaries `embedded-postgres` npm package se aati hain aur data backend/.pgdata me rehta hai.
 * LOCAL_POSTGRES=false ho to ye file kuch nahi karti.
 */
import { spawn } from 'node:child_process';
import { chmod, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { BACKEND_DIR, env } from '../config/env.js';

const DATA_DIR = path.join(BACKEND_DIR, '.pgdata');
const LOG_FILE = path.join(BACKEND_DIR, 'postgres.log');

// Har operating system ka binary package alag hota hai, e.g. @embedded-postgres/windows-x64
async function loadBinaries() {
  const platform = process.platform === 'win32' ? 'windows' : process.platform;
  const bin = await import(`@embedded-postgres/${platform}-${process.arch}`);
  if (platform !== 'windows') {
    await Promise.all([bin.initdb, bin.pg_ctl, bin.postgres].map((file) => chmod(file, 0o755)));
  }
  return bin;
}

// Program chalao aur exit code lo. stdio 'ignore' zaruri hai, warna pg_ctl start kabhi return nahi karta.
// windowsHide se PostgreSQL ki alag window nahi khulti. Khulti to use band karne par database bhi band ho jata.
function run(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'ignore', windowsHide: true });
    child.on('error', reject);
    child.on('exit', resolve);
  });
}

// Sirf pehli baar: khaali database cluster banata hai.
async function initialiseCluster(initdb) {
  const passwordFile = path.join(BACKEND_DIR, '.pgpass.tmp');
  await writeFile(passwordFile, decodeURIComponent(env.databaseUrl.password), { mode: 0o600 });
  try {
    const code = await run(initdb, [
      '-D', DATA_DIR,
      '-U', decodeURIComponent(env.databaseUrl.username),
      `--pwfile=${passwordFile}`,
      '--auth=scram-sha-256',
      '--encoding=UTF8',
      '--locale=C',
    ]);
    if (code !== 0) throw new Error(`Could not create the local database cluster (exit code ${code}).`);
  } finally {
    await rm(passwordFile, { force: true });
  }
}

/** PostgreSQL chal raha hai to kuch mat karo, band hai to start karo. */
export async function startLocalPostgres() {
  if (!env.localPostgres) return;
  const { initdb, pg_ctl: pgCtl } = await loadBinaries();

  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) await initialiseCluster(initdb);
  if ((await run(pgCtl, ['status', '-D', DATA_DIR])) === 0) return;

  const port = env.databaseUrl.port || '5432';
  const code = await run(pgCtl, [
    'start', '-w', '-D', DATA_DIR, '-l', LOG_FILE, '-o', `-p ${port} -c listen_addresses=localhost`,
  ]);
  if (code !== 0) throw new Error(`Local PostgreSQL did not start on port ${port}. See backend/postgres.log.`);
}

export async function stopLocalPostgres() {
  if (!env.localPostgres || !existsSync(DATA_DIR)) return;
  const { pg_ctl: pgCtl } = await loadBinaries();
  await run(pgCtl, ['stop', '-D', DATA_DIR, '-m', 'fast', '-w']);
}

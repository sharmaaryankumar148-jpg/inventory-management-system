import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// .env file load karo. File na mile to system ke environment variables hi use honge.
try {
  process.loadEnvFile(path.join(BACKEND_DIR, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const { JWT_SECRET = '', DATABASE_URL } = process.env;

if (!DATABASE_URL || JWT_SECRET.length < 32) {
  console.error('Config missing: DATABASE_URL and a JWT_SECRET of at least 32 characters are required.');
  console.error('Run "npm run setup" inside the backend folder first.');
  process.exit(1);
}

// Tests alag database (<name>_test) par chalte hain, taaki asli data kabhi touch na ho.
const databaseUrl = new URL(DATABASE_URL);
if (process.env.NODE_ENV === 'test') databaseUrl.pathname += '_test';

export const env = {
  port: Number(process.env.PORT) || 5000,
  databaseUrl,
  databaseName: decodeURIComponent(databaseUrl.pathname.slice(1)),
  localPostgres: process.env.LOCAL_POSTGRES === 'true',
  // Hosting par app ke aage kitne proxy hain. 0 = local, seedha http. Zyada = https proxy ke peeche.
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  jwtSecret: JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
};

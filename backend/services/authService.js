import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

const SALT_ROUNDS = 10;
// Username galat ho tab bhi ek compare chalate hain, taaki response time se pata na chale ki user exist karta hai.
const DUMMY_HASH = await bcrypt.hash('no-such-user', SALT_ROUNDS);

function createSession(user) {
  const token = jwt.sign({ username: user.username }, env.jwtSecret, {
    subject: String(user.id),
    expiresIn: env.jwtExpiresIn,
  });
  return { token, user: { id: user.id, username: user.username } };
}

/** Naya user. Password kabhi plain text me save nahi hota, sirf bcrypt hash save hota hai. */
export async function register({ username, password }) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const { rows: [user] } = await query(
    `INSERT INTO users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING RETURNING id, username`,
    [username, passwordHash],
  );
  if (!user) throw new ApiError(409, 'That username is already taken.');
  return createSession(user);
}

/** Password hash se match karo, sahi hua to JWT token do. */
export async function login({ username, password }) {
  const { rows: [user] } = await query(
    'SELECT id, username, password_hash FROM users WHERE username = $1',
    [username],
  );
  const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  // Dono case me same message, taaki koi usernames guess na kar sake.
  if (!user || !matches) throw new ApiError(401, 'Incorrect username or password.');
  return createSession(user);
}

export async function getUser(userId) {
  const { rows: [user] } = await query('SELECT id, username, created_at FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(401, 'This account no longer exists.');
  return user;
}

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Har protected route se pehle chalta hai. Header: "Authorization: Bearer <token>"
 * Token sahi hai to req.user set hota hai. Aage ki har query isi req.user.id se filter hoti hai.
 */
export function requireAuth(req, res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Please log in to continue.');
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub), username: payload.username };
  } catch {
    throw new ApiError(401, 'Your session has expired. Please log in again.');
  }
  next();
}

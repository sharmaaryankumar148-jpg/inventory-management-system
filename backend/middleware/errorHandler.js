import { ApiError } from '../utils/ApiError.js';

// PostgreSQL error code -> user ko samajh aane wala jawab
const DATABASE_ERRORS = {
  22003: [400, 'That number is too large.'],
  22021: [400, 'The text contains unsupported characters.'],
  23503: [409, 'A related record no longer exists.'],
  23505: [409, 'This record already exists.'],
  23514: [400, 'The value is outside the allowed range.'],
  // Database band hai ya abhi start ho raha hai.
  ECONNREFUSED: [503, 'The database is not running. Restart the app, then try again.'],
  '57P03': [503, 'The database is starting up. Please try again in a moment.'],
};

export function notFound(req) {
  throw new ApiError(404, `No API route for ${req.method} ${req.originalUrl.split('?')[0]}.`);
}

/**
 * Saare errors yahin aate hain. Andar ki details sirf server log me jati hain, user ko nahi.
 * Express error handler ko 4 arguments se pehchanta hai, isliye `next` rakhna zaruri hai.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { message: err.message, fields: err.fields } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'The request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'The request is too large.' } });
  }
  if (DATABASE_ERRORS[err.code]) {
    const [status, message] = DATABASE_ERRORS[err.code];
    return res.status(status).json({ error: { message } });
  }
  console.error(`${req.method} ${req.path} failed:`, err);
  return res.status(500).json({ error: { message: 'Something went wrong on the server. Please try again.' } });
}

import { ApiError } from './ApiError.js';

const MAX_ID = 2147483647; // PostgreSQL INTEGER ki limit
const MAX_QUANTITY = 1000000;

const isWhole = (value, min, max) =>
  (typeof value === 'number' || typeof value === 'string')
  && /^\d{1,10}$/.test(String(value)) && Number(value) >= min && Number(value) <= max;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Saare galat fields ek saath batata hai, taaki user ko baar-baar submit na karna pade.
function assertValid(errors) {
  const messages = Object.values(errors);
  if (messages.length) throw new ApiError(400, messages.join(' '), errors);
}

/** URL ka :id check karta hai, e.g. /products/abc par 400. */
export function parseId(value) {
  if (!isWhole(value, 1, MAX_ID)) throw new ApiError(400, 'Invalid product ID.');
  return Number(value);
}

export function parseNewUser(body = {}) {
  const errors = {};
  const username = text(body.username).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    errors.username = 'Username must be 3 to 30 characters: letters, numbers or underscore.';
  }
  // bcrypt sirf pehle 72 bytes padhta hai, isliye usse lamba password allow nahi karte.
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    errors.password = 'Password must be 8 to 72 characters.';
  }
  assertValid(errors);
  return { username, password };
}

export function parseLogin(body = {}) {
  const username = text(body.username).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) throw new ApiError(400, 'Enter your username and password.');
  return { username, password };
}

/** Product ke common fields. Create aur update dono yahi use karte hain. */
function checkProduct(body) {
  const errors = {};
  const product = {
    name: text(body.name),
    category: text(body.category),
    description: text(body.description) || null,
    price: String(body.price ?? '').trim(),
    minStockLevel: Number(body.min_stock_level ?? 0),
  };
  if (!product.name || product.name.length > 120) errors.name = 'Product name is required (up to 120 characters).';
  if (!product.category || product.category.length > 60) errors.category = 'Category is required (up to 60 characters).';
  if (product.description?.length > 500) errors.description = 'Description can be up to 500 characters.';
  // Price string hi rakhte hain, taaki float ki rounding galti database tak na pahunche.
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(product.price)) {
    errors.price = 'Price must be 0 or more, with up to 2 decimal places.';
  }
  if (!isWhole(body.min_stock_level ?? 0, 0, MAX_QUANTITY)) {
    errors.min_stock_level = 'Minimum stock must be a whole number, 0 or more.';
  }
  return { product, errors };
}

export function parseNewProduct(body = {}) {
  const { product, errors } = checkProduct(body);
  if (!isWhole(body.quantity ?? 0, 0, MAX_QUANTITY)) {
    errors.quantity = 'Opening quantity must be a whole number, 0 or more.';
  }
  assertValid(errors);
  return { ...product, quantity: Number(body.quantity ?? 0) };
}

export function parseProductUpdate(body = {}) {
  const { product, errors } = checkProduct(body);
  // Quantity yahan se badli to history me record nahi banega. Isliye saaf mana karte hain.
  if (body.quantity !== undefined) {
    errors.quantity = 'Quantity cannot be edited here. Use stock-in or stock-out.';
  }
  assertValid(errors);
  return product;
}

export function parseMovement(body = {}) {
  const errors = {};
  const reason = text(body.reason) || null;
  if (!isWhole(body.quantity, 1, MAX_QUANTITY)) {
    errors.quantity = 'Quantity must be a whole number between 1 and 1,000,000.';
  }
  if (reason?.length > 200) errors.reason = 'Reason can be up to 200 characters.';
  assertValid(errors);
  return { quantity: Number(body.quantity), reason };
}

/** ?page=2&limit=10 ko safe numbers me badalta hai. Limit max 100, taaki ek request sab kuch na maang le. */
export function parsePaging(query) {
  const page = isWhole(query.page, 1, 1000000) ? Number(query.page) : 1;
  const limit = isWhole(query.limit, 1, 100) ? Number(query.limit) : 10;
  return { page, limit, offset: (page - 1) * limit };
}

/** Search text. % aur _ LIKE me special hote hain, isliye unhe normal character bana dete hain. */
export function parseSearch(value) {
  const search = text(value).slice(0, 120);
  return search ? `%${search.replace(/[\\%_]/g, '\\$&')}%` : null;
}

export function parseOption(value, allowed) {
  if (value === undefined || value === '') return null;
  if (!allowed.includes(value)) throw new ApiError(400, `Allowed values: ${allowed.join(', ')}.`);
  return value;
}

export const parseText = (value) => text(value) || null;

import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { toPage } from '../utils/paging.js';

// Stock status ka rule sirf yahan likha hai. Products, reports aur dashboard sab yahi use karte hain.
export const STOCK_STATUS = `CASE
  WHEN quantity = 0 THEN 'OUT_OF_STOCK'
  WHEN quantity <= min_stock_level THEN 'LOW_STOCK'
  ELSE 'IN_STOCK' END`;
export const STATUS_VALUES = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'];

const COLUMNS = `id, name, category, description, price, quantity, min_stock_level,
  ${STOCK_STATUS} AS status, created_at, updated_at`;

const notFound = () => new ApiError(404, 'Product not found.');

/**
 * Product list: search + filter + pagination.
 * Filter NULL ho to wo condition apne aap skip ho jati hai, isliye SQL string jodni nahi padti.
 */
export async function listProducts(userId, { search, category, status, page, limit, offset }) {
  const where = `WHERE user_id = $1
    AND ($2::text IS NULL OR name ILIKE $2)
    AND ($3::text IS NULL OR category = $3)
    AND ($4::text IS NULL OR ${STOCK_STATUS} = $4)`;
  const filters = [userId, search, category, status];
  const [items, count] = await Promise.all([
    query(`SELECT ${COLUMNS} FROM products ${where} ORDER BY created_at DESC, id DESC LIMIT $5 OFFSET $6`,
      [...filters, limit, offset]),
    query(`SELECT COUNT(*) AS total FROM products ${where}`, filters),
  ]);
  return toPage(items.rows, count.rows[0].total, page, limit);
}

export async function listCategories(userId) {
  const { rows } = await query('SELECT DISTINCT category FROM products WHERE user_id = $1 ORDER BY category', [userId]);
  return rows.map((row) => row.category);
}

/** user_id bhi match hona chahiye. Doosre user ka product maango to 404, jaise wo exist hi nahi karta. */
export async function getProduct(userId, productId) {
  const { rows: [product] } = await query(
    `SELECT ${COLUMNS} FROM products WHERE id = $1 AND user_id = $2`, [productId, userId]);
  if (!product) throw notFound();
  return product;
}

/** Naya product. Opening quantity di hai to uska IN transaction bhi usi database transaction me banta hai. */
export function createProduct(userId, data) {
  return withTransaction(async (client) => {
    const { rows: [product] } = await client.query(
      `INSERT INTO products (user_id, name, category, description, price, quantity, min_stock_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [userId, data.name, data.category, data.description, data.price, data.quantity, data.minStockLevel],
    );
    if (data.quantity > 0) {
      await client.query(
        `INSERT INTO stock_transactions (user_id, product_id, type, quantity, reason)
         VALUES ($1, $2, 'IN', $3, 'Opening stock')`,
        [userId, product.id, data.quantity],
      );
    }
    return product;
  });
}

/** Details update karta hai. Quantity yahan jaan-bujhkar nahi hai, wo sirf stockService badalta hai. */
export async function updateProduct(userId, productId, data) {
  const { rows: [product] } = await query(
    `UPDATE products
     SET name = $3, category = $4, description = $5, price = $6, min_stock_level = $7, updated_at = now()
     WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
    [productId, userId, data.name, data.category, data.description, data.price, data.minStockLevel],
  );
  if (!product) throw notFound();
  return product;
}

/** Product delete. Uski stock history bhi CASCADE se delete hoti hai. */
export async function deleteProduct(userId, productId) {
  const { rowCount } = await query('DELETE FROM products WHERE id = $1 AND user_id = $2', [productId, userId]);
  if (!rowCount) throw notFound();
}

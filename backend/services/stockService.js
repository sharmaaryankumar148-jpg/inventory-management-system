import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { toPage } from '../utils/paging.js';
import { STOCK_STATUS, getProduct } from './productService.js';

/**
 * Stock IN / OUT: project ka sabse important function.
 *
 * 1) UPDATE aur INSERT ek hi database transaction me hain: ya dono honge, ya koi nahi.
 * 2) "quantity >= $3" check UPDATE ke andar hi hai. PostgreSQL row ko lock kar deta hai, isliye do log
 *    ek saath last item nikaalein to ek safal hoga aur doosre ko error milega. Stock negative nahi hota.
 */
export function moveStock(userId, productId, type, { quantity, reason }) {
  return withTransaction(async (client) => {
    const change = type === 'IN' ? 'quantity + $3' : 'quantity - $3';
    const guard = type === 'IN' ? '' : 'AND quantity >= $3';
    const { rows: [product] } = await client.query(
      `UPDATE products SET quantity = ${change}, updated_at = now()
       WHERE id = $1 AND user_id = $2 ${guard}
       RETURNING id, name, quantity, min_stock_level, ${STOCK_STATUS} AS status`,
      [productId, userId, quantity],
    );

    // Update nahi hua: ya to product hai hi nahi, ya stock kam hai. Sahi wajah batao.
    if (!product) {
      const { rows: [current] } = await client.query(
        'SELECT quantity FROM products WHERE id = $1 AND user_id = $2', [productId, userId]);
      if (!current) throw new ApiError(404, 'Product not found.');
      throw new ApiError(409, `Not enough stock. Only ${current.quantity} available, you asked for ${quantity}.`);
    }

    const { rows: [transaction] } = await client.query(
      `INSERT INTO stock_transactions (user_id, product_id, type, quantity, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, product_id, user_id, type, quantity, reason, created_at`,
      [userId, productId, type, quantity, reason],
    );
    return { product, transaction };
  });
}

/** Transaction history, naya sabse upar. productId diya to sirf usi product ki history. */
export async function listTransactions(userId, { productId = null, search = null, type = null, page, limit, offset }) {
  if (productId) await getProduct(userId, productId); // product kisi aur ka hai to yahin 404

  const from = `FROM stock_transactions t
    JOIN products p ON p.id = t.product_id
    JOIN users u ON u.id = t.user_id
    WHERE t.user_id = $1
      AND ($2::int IS NULL OR t.product_id = $2)
      AND ($3::text IS NULL OR p.name ILIKE $3)
      AND ($4::text IS NULL OR t.type = $4)`;
  const filters = [userId, productId, search, type];
  const [items, count] = await Promise.all([
    query(`SELECT t.id, t.product_id, p.name AS product_name, p.category, t.type, t.quantity, t.reason,
             u.username, t.created_at
           ${from} ORDER BY t.created_at DESC, t.id DESC LIMIT $5 OFFSET $6`, [...filters, limit, offset]),
    query(`SELECT COUNT(*) AS total ${from}`, filters),
  ]);
  return toPage(items.rows, count.rows[0].total, page, limit);
}

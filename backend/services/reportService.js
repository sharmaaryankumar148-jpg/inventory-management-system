import { query } from '../config/db.js';
import { STOCK_STATUS } from './productService.js';

/** Low stock: quantity <= minimum. Jisme sabse zyada kami hai wo sabse upar. limit NULL = saari rows. */
export async function lowStock(userId, limit = null) {
  const { rows } = await query(
    `SELECT id, name, category, quantity, min_stock_level, ${STOCK_STATUS} AS status
     FROM products WHERE user_id = $1 AND quantity <= min_stock_level
     ORDER BY quantity - min_stock_level, name LIMIT $2`,
    [userId, limit],
  );
  return rows;
}

/** Category-wise products, units aur value. Dashboard aur valuation report dono yahi use karte hain. */
export async function categoryTotals(userId) {
  const { rows } = await query(
    `SELECT category, COUNT(*) AS product_count, SUM(quantity) AS total_quantity, SUM(price * quantity) AS total_value
     FROM products WHERE user_id = $1
     GROUP BY category ORDER BY total_value DESC, category`,
    [userId],
  );
  return rows;
}

/** Valuation = SUM(price x quantity). Poora hisaab database karta hai, JavaScript float se nahi. */
export async function valuation(userId) {
  const [products, categories, total] = await Promise.all([
    query(`SELECT id, name, category, price, quantity, price * quantity AS stock_value
           FROM products WHERE user_id = $1 ORDER BY stock_value DESC, name`, [userId]),
    categoryTotals(userId),
    query('SELECT COALESCE(SUM(price * quantity), 0) AS total_value FROM products WHERE user_id = $1', [userId]),
  ]);
  return { total_value: total.rows[0].total_value, categories, products: products.rows };
}

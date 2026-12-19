import { query } from '../config/db.js';
import { categoryTotals, lowStock } from './reportService.js';
import { listTransactions } from './stockService.js';

const productTotals = (userId) => query(
  `SELECT COUNT(*) AS total_products,
          COALESCE(SUM(quantity), 0) AS total_stock_quantity,
          COALESCE(SUM(price * quantity), 0) AS total_inventory_value,
          COUNT(*) FILTER (WHERE quantity <= min_stock_level) AS low_stock_count
   FROM products WHERE user_id = $1`,
  [userId],
);

// FILTER se ek hi scan me IN aur OUT dono ka count aur sum mil jata hai.
const movementTotals = (userId) => query(
  `SELECT COUNT(*) FILTER (WHERE type = 'IN') AS stock_in_transactions,
          COUNT(*) FILTER (WHERE type = 'OUT') AS stock_out_transactions,
          COALESCE(SUM(quantity) FILTER (WHERE type = 'IN'), 0) AS stock_in_units,
          COALESCE(SUM(quantity) FILTER (WHERE type = 'OUT'), 0) AS stock_out_units
   FROM stock_transactions WHERE user_id = $1`,
  [userId],
);

// generate_series har din ki row banata hai, isliye jis din koi movement nahi hua wo chart me 0 dikhta hai.
const dailyMovement = (userId, days) => query(
  `SELECT to_char(day, 'YYYY-MM-DD') AS date,
          COALESCE(SUM(t.quantity) FILTER (WHERE t.type = 'IN'), 0) AS stock_in,
          COALESCE(SUM(t.quantity) FILTER (WHERE t.type = 'OUT'), 0) AS stock_out
   FROM generate_series(current_date - ($2::int - 1), current_date, interval '1 day') AS day
   LEFT JOIN stock_transactions t
     ON t.user_id = $1 AND t.created_at >= day AND t.created_at < day + interval '1 day'
   GROUP BY day ORDER BY day`,
  [userId, days],
);

const topStockOut = (userId) => query(
  `SELECT p.id, p.name, p.category, SUM(t.quantity) AS units_out, COUNT(*) AS transactions
   FROM stock_transactions t JOIN products p ON p.id = t.product_id
   WHERE t.user_id = $1 AND t.type = 'OUT'
   GROUP BY p.id ORDER BY units_out DESC, p.name LIMIT 5`,
  [userId],
);

/** Dashboard ka poora data ek hi API call me. Queries parallel chalti hain, isliye response fast aata hai. */
export async function getAnalytics(userId, days) {
  const [products, movements, daily, top, categories, alerts, recent] = await Promise.all([
    productTotals(userId),
    movementTotals(userId),
    dailyMovement(userId, days),
    topStockOut(userId),
    categoryTotals(userId),
    lowStock(userId, 5),
    listTransactions(userId, { page: 1, limit: 8, offset: 0 }),
  ]);
  return {
    summary: { ...products.rows[0], ...movements.rows[0] },
    daily_movement: daily.rows,
    top_stock_out_products: top.rows,
    category_inventory: categories,
    low_stock_products: alerts,
    recent_transactions: recent.items,
  };
}

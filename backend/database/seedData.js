import bcrypt from 'bcrypt';
import { query, withTransaction } from '../config/db.js';

// Ye sirf local demo login hai. Real use ke liye register page se apna account banao.
export const DEMO_USER = { username: 'demo', password: 'demo12345' };

const OPENING_DAY = 30;

// movements: [kitne din pehle, 'IN' ya 'OUT', quantity, reason]
const PRODUCTS = [
  { name: 'Basmati Rice 5 kg', category: 'Grocery', price: 549, min: 15, opening: 60, description: 'Long grain aged rice',
    movements: [[26, 'OUT', 12, 'Counter sales'], [19, 'OUT', 14, 'Counter sales'], [12, 'IN', 30, 'Supplier delivery'], [8, 'OUT', 11, 'Counter sales'], [2, 'OUT', 9, 'Counter sales']] },
  { name: 'Toor Dal 1 kg', category: 'Grocery', price: 168, min: 20, opening: 80, description: 'Unpolished dal',
    movements: [[24, 'OUT', 22, 'Counter sales'], [13, 'OUT', 25, 'Counter sales'], [6, 'OUT', 18, 'Counter sales']] },
  { name: 'Sunflower Oil 1 L', category: 'Grocery', price: 145, min: 25, opening: 70, description: 'Refined cooking oil',
    movements: [[22, 'OUT', 28, 'Counter sales'], [11, 'OUT', 21, 'Counter sales'], [10, 'IN', 40, 'Supplier delivery'], [4, 'OUT', 19, 'Counter sales']] },
  { name: 'Whole Wheat Atta 10 kg', category: 'Grocery', price: 465, min: 10, opening: 40, description: null,
    movements: [[20, 'OUT', 10, 'Counter sales'], [7, 'OUT', 12, 'Counter sales']] },
  { name: 'Green Tea 100 bags', category: 'Beverages', price: 320, min: 12, opening: 45, description: 'Box of 100 tea bags',
    movements: [[18, 'OUT', 8, 'Counter sales'], [9, 'OUT', 10, 'Counter sales'], [3, 'OUT', 6, 'Counter sales']] },
  { name: 'Instant Coffee 200 g', category: 'Beverages', price: 410, min: 12, opening: 36, description: null,
    movements: [[21, 'OUT', 14, 'Counter sales'], [5, 'OUT', 17, 'Counter sales']] },
  { name: 'Mango Juice 1 L', category: 'Beverages', price: 99, min: 18, opening: 48, description: 'Tetra pack',
    movements: [[17, 'OUT', 20, 'Counter sales'], [12, 'IN', 24, 'Supplier delivery'], [6, 'OUT', 22, 'Counter sales'], [1, 'OUT', 8, 'Counter sales']] },
  { name: 'Bath Soap Pack of 4', category: 'Personal Care', price: 156, min: 20, opening: 90, description: null,
    movements: [[23, 'OUT', 16, 'Counter sales'], [10, 'OUT', 21, 'Counter sales'], [2, 'OUT', 13, 'Counter sales']] },
  { name: 'Herbal Shampoo 340 ml', category: 'Personal Care', price: 275, min: 10, opening: 30, description: null,
    movements: [[16, 'OUT', 9, 'Counter sales'], [8, 'OUT', 2, 'Damaged in storage'], [5, 'OUT', 12, 'Counter sales']] },
  { name: 'Toothpaste 150 g', category: 'Personal Care', price: 95, min: 15, opening: 65, description: null,
    movements: [[15, 'OUT', 18, 'Counter sales'], [3, 'OUT', 14, 'Counter sales']] },
  { name: 'A4 Notebook 200 pages', category: 'Stationery', price: 85, min: 30, opening: 120, description: 'Ruled, soft cover',
    movements: [[25, 'OUT', 35, 'School order'], [14, 'OUT', 30, 'Counter sales'], [9, 'IN', 50, 'Supplier delivery'], [4, 'OUT', 26, 'Counter sales']] },
  { name: 'Ball Pen Box of 10', category: 'Stationery', price: 70, min: 15, opening: 55, description: 'Blue ink',
    movements: [[14, 'OUT', 20, 'School order'], [2, 'OUT', 11, 'Counter sales']] },
  { name: 'LED Bulb 9 W', category: 'Household', price: 110, min: 20, opening: 50, description: 'Cool daylight, B22 base',
    movements: [[19, 'OUT', 24, 'Counter sales'], [7, 'OUT', 26, 'Counter sales']] },
  { name: 'Dishwash Liquid 750 ml', category: 'Household', price: 185, min: 12, opening: 42, description: null,
    movements: [[18, 'OUT', 11, 'Counter sales'], [6, 'IN', 18, 'Supplier delivery'], [1, 'OUT', 9, 'Counter sales']] },
];

export async function demoUserExists() {
  const { rowCount } = await query('SELECT 1 FROM users WHERE username = $1', [DEMO_USER.username]);
  return rowCount > 0;
}

/**
 * Demo user aur uska data banata hai. Product ki final quantity alag se nahi likhi,
 * wo movements ke jod-ghatav se nikalti hai, isliye history aur stock hamesha match karte hain.
 */
export async function seedDemoData() {
  const passwordHash = await bcrypt.hash(DEMO_USER.password, 10);

  return withTransaction(async (client) => {
    const { rows: [user] } = await client.query(
      `INSERT INTO users (username, password_hash) VALUES ($1, $2)
       ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [DEMO_USER.username, passwordHash],
    );
    // Products delete hote hi unke transactions bhi CASCADE se delete ho jate hain.
    await client.query('DELETE FROM products WHERE user_id = $1', [user.id]);

    const history = [];
    for (const product of PRODUCTS) {
      const movements = [[OPENING_DAY, 'IN', product.opening, 'Opening stock'], ...product.movements];
      const quantity = movements.reduce((sum, [, type, qty]) => sum + (type === 'IN' ? qty : -qty), 0);
      const { rows: [row] } = await client.query(
        `INSERT INTO products (user_id, name, category, description, price, quantity, min_stock_level, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now() - make_interval(days => $8)) RETURNING id`,
        [user.id, product.name, product.category, product.description, product.price, quantity, product.min, OPENING_DAY],
      );
      for (const movement of movements) history.push([row.id, ...movement]);
    }

    // Purane se naye order me insert karo, taaki transaction ID bhi date ke saath badhe.
    history.sort((a, b) => b[1] - a[1]);
    for (const [index, [productId, daysAgo, type, quantity, reason]] of history.entries()) {
      // Har entry ka time 7 minute alag rakhte hain, taaki history ka order hamesha saaf rahe.
      await client.query(
        `INSERT INTO stock_transactions (user_id, product_id, type, quantity, reason, created_at)
         VALUES ($1, $2, $3, $4, $5, now() - make_interval(days => $6, mins => $7))`,
        [user.id, productId, type, quantity, reason, daysAgo, (history.length - index) * 7],
      );
    }
    return { products: PRODUCTS.length, transactions: history.length };
  });
}

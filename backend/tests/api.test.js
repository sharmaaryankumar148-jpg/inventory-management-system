/** npm test: asli PostgreSQL par poori API check karta hai, alag `<db>_test` database me. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.NODE_ENV = 'test'; // env.js load hone se pehle set hona zaruri hai
const { pool, query } = await import('../config/db.js');
const { env } = await import('../config/env.js');
const { initDatabase } = await import('../database/init.js');
const { startLocalPostgres } = await import('../database/localPostgres.js');
const { DEMO_USER, seedDemoData } = await import('../database/seedData.js');
const { app } = await import('../app.js');

let server;
let base;
let asha;
let ravi;

async function call(method, path, { token, body, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...((body !== undefined || raw) && { 'content-type': 'application/json' }),
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  const json = res.headers.get('content-type')?.includes('application/json');
  return { status: res.status, body: json ? JSON.parse(text) : text, headers: res.headers };
}

const addProduct = async (token, fields = {}) => {
  const res = await call('POST', '/products', {
    token, body: { name: 'Test item', category: 'Test', price: 10, quantity: 10, min_stock_level: 2, ...fields },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.product;
};

before(async () => {
  assert.match(env.databaseName, /_test$/);
  await startLocalPostgres();
  await initDatabase();
  await query('TRUNCATE users RESTART IDENTITY CASCADE');
  server = app.listen(0);
  await new Promise((resolve) => { server.once('listening', resolve); });
  base = `http://localhost:${server.address().port}/api`;
  asha = (await call('POST', '/auth/register', { body: { username: 'Asha', password: 'asha-pass-1' } })).body.token;
  ravi = (await call('POST', '/auth/register', { body: { username: 'ravi', password: 'ravi-pass-1' } })).body.token;
});

after(async () => {
  server?.close();
  server?.closeAllConnections();
  await pool.end();
});

test('1. a user can register and log in', async () => {
  const ok = await call('POST', '/auth/login', { body: { username: 'asha', password: 'asha-pass-1' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal(JSON.stringify(ok.body).includes('hash'), false);

  const me = await call('GET', '/auth/me', { token: ok.body.token });
  assert.equal(me.body.user.username, 'asha');
  assert.equal('password_hash' in me.body.user, false);

  const { rows: [row] } = await query("SELECT password_hash FROM users WHERE username = 'asha'");
  assert.match(row.password_hash, /^\$2b\$10\$/);

  assert.equal((await call('POST', '/auth/login', { body: { username: 'asha', password: 'wrong' } })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { username: 'nobody', password: 'wrong' } })).status, 401);
  assert.equal((await call('POST', '/auth/register', { body: { username: 'ASHA', password: 'asha-pass-1' } })).status, 409);
  assert.equal((await call('POST', '/auth/register', { body: { username: 'x', password: 'short' } })).status, 400);
  assert.equal((await call('POST', '/auth/login')).status, 400);
});

test('2. protected endpoints reject missing, broken and forged tokens', async () => {
  const routes = [['GET', '/products'], ['POST', '/products'], ['GET', '/products/1'], ['PUT', '/products/1'],
    ['DELETE', '/products/1'], ['POST', '/products/1/stock-in'], ['POST', '/products/1/stock-out'],
    ['GET', '/products/1/transactions'], ['GET', '/transactions'], ['GET', '/reports/low-stock'],
    ['GET', '/reports/valuation'], ['GET', '/dashboard/analytics'], ['GET', '/auth/me']];
  const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${
    Buffer.from('{"sub":"1","username":"asha"}').toString('base64url')}.`;
  for (const [method, path] of routes) {
    for (const token of [undefined, 'garbage', unsigned]) {
      assert.equal((await call(method, path, { token })).status, 401, `${method} ${path}`);
    }
  }
});

test('3. products can be added, viewed, searched, filtered, updated and deleted', async () => {
  const product = await addProduct(asha, { name: '100% Cotton Shirt', category: 'Clothing', price: '499.50', quantity: 5 });
  assert.equal(product.price, 499.5);
  await addProduct(asha, { name: 'Blue Jeans', category: 'Clothing' });

  const search = await call('GET', '/products?search=cotton', { token: asha });
  assert.deepEqual(search.body.items.map((p) => p.name), ['100% Cotton Shirt']);
  const percent = await call('GET', `/products?search=${encodeURIComponent('%')}`, { token: asha });
  assert.equal(percent.body.pagination.total, 1);

  const page2 = await call('GET', '/products?category=Clothing&limit=1&page=2', { token: asha });
  assert.equal(page2.body.items.length, 1);
  assert.deepEqual(page2.body.pagination, { page: 2, limit: 1, total: 2, pages: 2 });
  assert.deepEqual((await call('GET', '/products/categories', { token: asha })).body.categories, ['Clothing']);

  const edit = { name: 'Linen Shirt', category: 'Clothing', price: 650, min_stock_level: 3 };
  const updated = await call('PUT', `/products/${product.id}`, { token: asha, body: edit });
  assert.equal(updated.body.product.name, 'Linen Shirt');
  assert.equal(updated.body.product.quantity, 5);
  assert.ok(updated.body.product.updated_at > updated.body.product.created_at);
  // Quantity bina transaction ke badalni nahi chahiye.
  assert.equal((await call('PUT', `/products/${product.id}`, { token: asha, body: { ...edit, quantity: 99 } })).status, 400);

  assert.equal((await call('DELETE', `/products/${product.id}`, { token: asha })).status, 204);
  assert.equal((await call('GET', `/products/${product.id}`, { token: asha })).status, 404);
});

test('invalid input is rejected with a 4xx status', async () => {
  const good = { name: 'X', category: 'Y', price: 1, quantity: 1 };
  const bad = [{ price: -1 }, { price: 'abc' }, { price: 1.999 }, { price: null }, { price: 1e21 }, { quantity: -1 },
    { quantity: 1.5 }, { quantity: 'x' }, { quantity: 1e9 }, { min_stock_level: -5 }, { name: '   ' },
    { name: 'a'.repeat(121) }, { category: '' }, { name: { a: 1 } }, { name: 'a\u0000b' }];
  for (const fields of bad) {
    const res = await call('POST', '/products', { token: asha, body: { ...good, ...fields } });
    assert.equal(res.status, 400, JSON.stringify(fields).slice(0, 60));
  }
  assert.equal((await call('POST', '/products', { token: asha, raw: '{bad' })).status, 400);
  assert.equal((await call('POST', '/products', { token: asha })).status, 400);
  assert.equal((await call('GET', '/products/abc', { token: asha })).status, 400);
  assert.equal((await call('GET', '/products/99999999999', { token: asha })).status, 400);
  assert.equal((await call('GET', '/products?status=WRONG', { token: asha })).status, 400);
  assert.equal((await call('GET', '/nothing', { token: asha })).status, 404);
});

test('4-6. stock-in adds, stock-out subtracts and can never exceed what is available', async () => {
  const { id } = await addProduct(asha, { name: 'Counter', quantity: 10 });
  const path = `/products/${id}`;
  const stockIn = await call('POST', `${path}/stock-in`, { token: asha, body: { quantity: 15, reason: 'Delivery' } });
  assert.equal(stockIn.status, 201);
  assert.equal(stockIn.body.product.quantity, 25);
  const stockOut = await call('POST', `${path}/stock-out`, { token: asha, body: { quantity: 20 } });
  assert.equal(stockOut.body.product.quantity, 5);

  const tooMany = await call('POST', `${path}/stock-out`, { token: asha, body: { quantity: 6 } });
  assert.equal(tooMany.status, 409);
  assert.match(tooMany.body.error.message, /Only 5 available/);
  for (const quantity of [0, -5, 1.5, 'abc', null]) {
    assert.equal((await call('POST', `${path}/stock-in`, { token: asha, body: { quantity } })).status, 400);
    assert.equal((await call('POST', `${path}/stock-out`, { token: asha, body: { quantity } })).status, 400);
  }
  assert.equal((await call('POST', '/products/999999/stock-in', { token: asha, body: { quantity: 1 } })).status, 404);

  // Fail hui requests history me nahi aani chahiye.
  const history = await call('GET', `${path}/transactions`, { token: asha });
  assert.deepEqual(history.body.items.map((t) => [t.type, t.quantity, t.reason]),
    [['OUT', 20, null], ['IN', 15, 'Delivery'], ['IN', 10, 'Opening stock']]);
  assert.equal((await call('GET', path, { token: asha })).body.product.quantity, 5);
});

test('simultaneous stock-outs never oversell', async () => {
  const { id } = await addProduct(asha, { name: 'Last few', quantity: 10 });
  const results = await Promise.all(Array.from({ length: 30 }, () =>
    call('POST', `/products/${id}/stock-out`, { token: asha, body: { quantity: 1 } })));
  assert.equal(results.filter((r) => r.status === 201).length, 10);
  assert.equal(results.filter((r) => r.status === 409).length, 20);
  assert.equal((await call('GET', `/products/${id}`, { token: asha })).body.product.quantity, 0);
});

test('a failed history insert rolls the stock change back', async () => {
  const { id } = await addProduct(asha, { name: 'Atomic', quantity: 10 });
  await query("ALTER TABLE stock_transactions ADD CONSTRAINT block_test CHECK (reason <> 'block') NOT VALID");
  try {
    const res = await call('POST', `/products/${id}/stock-in`, { token: asha, body: { quantity: 5, reason: 'block' } });
    assert.equal(res.status, 400);
  } finally {
    await query('ALTER TABLE stock_transactions DROP CONSTRAINT block_test');
  }
  assert.equal((await call('GET', `/products/${id}`, { token: asha })).body.product.quantity, 10);
});

test('7-9. reports and dashboard match the database records', async () => {
  await seedDemoData();
  const { token } = (await call('POST', '/auth/login', { body: DEMO_USER })).body;

  // Expected values alag tarike se nikalo: raw rows lekar JavaScript me hisaab.
  const { rows: products } = await query(
    "SELECT p.* FROM products p JOIN users u ON u.id = p.user_id WHERE u.username = 'demo'");
  const { rows: moves } = await query(
    "SELECT t.* FROM stock_transactions t JOIN users u ON u.id = t.user_id WHERE u.username = 'demo'");
  const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
  const low = products.filter((p) => p.quantity <= p.min_stock_level);
  const totalValue = sum(products, (p) => Math.round(p.price * 100) * p.quantity) / 100;
  assert.ok(products.length >= 10 && low.length > 0 && low.length < products.length);

  const lowReport = await call('GET', '/reports/low-stock', { token });
  assert.deepEqual(lowReport.body.products.map((p) => p.id).sort(), low.map((p) => p.id).sort());

  const valuation = (await call('GET', '/reports/valuation', { token })).body;
  assert.equal(valuation.total_value, totalValue);
  assert.equal(sum(valuation.products, (p) => p.stock_value), totalValue);
  assert.equal(sum(valuation.categories, (c) => c.total_value), totalValue);

  const data = (await call('GET', '/dashboard/analytics', { token })).body;
  const ins = moves.filter((m) => m.type === 'IN');
  const outs = moves.filter((m) => m.type === 'OUT');
  assert.deepEqual(data.summary, {
    total_products: products.length,
    total_stock_quantity: sum(products, (p) => p.quantity),
    total_inventory_value: totalValue,
    low_stock_count: low.length,
    stock_in_transactions: ins.length,
    stock_out_transactions: outs.length,
    stock_in_units: sum(ins, (m) => m.quantity),
    stock_out_units: sum(outs, (m) => m.quantity),
  });
  assert.equal(data.daily_movement.length, 30);
  assert.equal(sum(data.daily_movement, (d) => d.stock_out), sum(outs, (m) => m.quantity));
  const expectedTop = products
    .map((p) => [p.name, sum(outs.filter((m) => m.product_id === p.id), (m) => m.quantity)])
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5);
  assert.deepEqual(data.top_stock_out_products.map((p) => [p.name, p.units_out]), expectedTop);

  // Har product ka stock uski history ke barabar hona chahiye.
  for (const product of products) {
    const own = moves.filter((m) => m.product_id === product.id);
    assert.equal(sum(own, (m) => (m.type === 'IN' ? m.quantity : -m.quantity)), product.quantity, product.name);
  }
});

test('CSV export is downloadable and safe to open in Excel', async () => {
  await addProduct(ravi, { name: '=HYPERLINK("x"), test', category: 'Misc', price: 2.5, quantity: 1, min_stock_level: 5 });
  const low = await call('GET', '/reports/low-stock?format=csv', { token: ravi });
  assert.match(low.headers.get('content-disposition'), /low-stock-report\.csv/);
  assert.ok(low.body.includes(`"'=HYPERLINK(""x""), test",Misc,1,5,Low stock`));
  const valuation = await call('GET', '/reports/valuation?format=csv', { token: ravi });
  assert.ok(valuation.body.trimEnd().endsWith('Total,,,,2.5'));
});

test("10. users cannot see or change each other's inventory", async () => {
  const { id } = await addProduct(asha, { name: 'Private item', quantity: 7 });
  const edit = { name: 'Changed', category: 'X', price: 1 };
  const attempts = [['GET', ''], ['PUT', '', edit], ['DELETE', ''], ['POST', '/stock-in', { quantity: 1 }],
    ['POST', '/stock-out', { quantity: 1 }], ['GET', '/transactions']];
  for (const [method, suffix, body] of attempts) {
    assert.equal((await call(method, `/products/${id}${suffix}`, { token: ravi, body })).status, 404, method + suffix);
  }
  const list = await call('GET', '/products?limit=100', { token: ravi });
  assert.equal(list.body.items.some((p) => p.id === id), false);
  const transactions = await call('GET', '/transactions?limit=100', { token: ravi });
  assert.equal(transactions.body.items.every((t) => t.username === 'ravi'), true);

  const mine = (await call('GET', `/products/${id}`, { token: asha })).body.product;
  assert.deepEqual([mine.name, mine.quantity], ['Private item', 7]);
  // Code me galti ho jaye tab bhi database khud mana karega.
  await assert.rejects(
    query(`INSERT INTO stock_transactions (user_id, product_id, type, quantity)
           SELECT id, $1, 'IN', 1 FROM users WHERE username = 'ravi'`, [id]),
    { code: '23503' });
});

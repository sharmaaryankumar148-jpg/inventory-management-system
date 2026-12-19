# Hinglish Guide: har feature kaise kaam karta hai

Ye file poora project simple Hinglish me samjhati hai. Har section me teen cheezein hain: **kya karta hai**, **kaise karta hai**, aur **code kahan hai**.

## 1. Request ka safar (architecture)

```
Browser (HTML/CSS/JS)
   |  fetch + JWT token
   v
routes  ->  middleware (token check)  ->  controller  ->  service  ->  PostgreSQL
```

| Layer | Kaam |
|---|---|
| `routes/` | Kaunsa URL kis function ko jayega |
| `middleware/` | Request ke beech ka check: login hai ya nahi, error aaya to kya bhejna hai |
| `controllers/` | Input validate karo, service ko call karo, response bhejo |
| `services/` | Asli business logic aur SQL queries |

**Alag-alag layers kyun?** Ek cheez badalni ho to ek hi jagah badalni padti hai. Jaise low stock ka rule sirf `productService.js` me likha hai, aur products, reports, dashboard sab wahi use karte hain.

Frontend ke liye alag server nahi hai. Express hi HTML files bhi deta hai, isliye ek command se poori app chal jati hai.

## 2. Database

Code: `backend/database/schema.sql`

| Table | Kya store hota hai |
|---|---|
| `users` | Username aur password ka hash |
| `products` | Product ki details aur current quantity |
| `stock_transactions` | Har stock-in aur stock-out ka record |

Zaruri baatein:

- **Primary key:** har row ki unique `id`.
- **Foreign key:** transaction usi product ka ban sakta hai jo exist karta hai aur usi user ka hai. `(product_id, user_id)` dono saath check hote hain.
- **CHECK constraint:** `quantity >= 0` aur `price >= 0`. Code me bug ho tab bhi database galat data nahi lega.
- **ON DELETE CASCADE:** product delete hua to uske transactions bhi delete ho jate hain.
- **Index:** kitaab ke index jaisa. `user_id` aur `created_at` par index hone se database ko poori table nahi padhni padti.

## 3. Register aur login

Code: `services/authService.js`, `middleware/auth.js`

1. User register karta hai. Password **bcrypt** se hash hota hai. Hash se wapas asli password nahi nikal sakta.
2. Login par diya hua password hash se compare hota hai.
3. Sahi hua to server **JWT token** deta hai. Ye ek signed pass hai jisme user ki ID hoti hai, aur ye 8 ghante chalta hai.
4. Browser har request me token bhejta hai: `Authorization: Bearer <token>`.
5. `requireAuth` middleware signature check karta hai. Token badla hua ya expired ho to **401** milta hai.

**Logout** me browser se token hata diya jata hai.

**15 minute me 20 galat attempts** ke baad login block ho jata hai, taaki koi password guess na karta rahe.

## 4. Har user ka data alag

Har SQL query me `WHERE user_id = $1` laga hai, aur ye ID **token se** aati hai, URL ya form se nahi. Isliye user A agar user B ke product ki ID bhi daal de to use **404 Product not found** milega.

## 5. Product CRUD

Code: `services/productService.js`

| Kaam | API |
|---|---|
| Naya product | `POST /api/products` |
| List, search, filter | `GET /api/products?search=rice&category=Grocery&page=1` |
| Ek product | `GET /api/products/:id` |
| Edit | `PUT /api/products/:id` |
| Delete | `DELETE /api/products/:id` |

- **Pagination:** ek baar me 10 products aate hain (`LIMIT` aur `OFFSET`), isliye hazaaron products par bhi page fast rahta hai.
- **Parameterized query:** value SQL string me nahi jodi jati, `$1`, `$2` se alag bheji jati hai. Isse SQL injection nahi hota.
- **Edit me quantity nahi badal sakte.** Agar badal paate to history me uska record nahi banta. Quantity sirf stock-in aur stock-out se badalti hai.
- Naye product ki opening quantity bhi ek `IN` transaction ke roop me save hoti hai.

## 6. Stock in aur stock out (sabse important)

Code: `services/stockService.js`, function `moveStock`

```sql
BEGIN;
UPDATE products SET quantity = quantity - 5
 WHERE id = 1 AND user_id = 1 AND quantity >= 5;
INSERT INTO stock_transactions (...) VALUES (...);
COMMIT;
```

**Atomic ka matlab:** dono kaam honge ya koi nahi. Agar INSERT fail ho jaye to `ROLLBACK` hota hai aur quantity purani wali hi rahti hai.

**Race condition kya hai?** Maan lo 1 item bacha hai aur do log ek saath bechte hain.

- Galat tarika: pehle `SELECT` se quantity dekho, phir `UPDATE` karo. Dono ko 1 dikhega, dono bech denge, stock -1 ho jayega.
- Hamara tarika: check `UPDATE` ke andar hi hai (`AND quantity >= 5`). PostgreSQL pehle user ke liye row lock karta hai. Doosra wait karta hai, phir use naya stock dikhta hai aur **409 Not enough stock** milta hai.

Test me 10 items par 30 requests ek saath bheji jati hain: theek 10 pass hoti hain, 20 fail.

## 7. Transaction history

Har movement ka record: kaunsa product, IN ya OUT, kitna, kab, kisne aur kyun. Is API me edit ya delete ka option hai hi nahi. Product ki quantity hamesha uske IN ke total minus OUT ke total ke barabar hoti hai.

## 8. Reports

Code: `services/reportService.js`

**Low stock:** jahan `quantity <= min_stock_level`. Quantity 0 ho to "Out of stock", warna "Low stock".

**Stock valuation:** `SUM(price * quantity)`. Product-wise, category-wise aur total teeno milte hain.

**Hisaab database me kyun?** Price `NUMERIC` type me hai, jo paise ka exact hisaab rakhta hai. JavaScript me `0.1 + 0.2 = 0.30000000000000004` hota hai.

**CSV export:** URL me `?format=csv` lagta hai. Koi product name `=` se shuru ho to Excel use formula na samjhe, iska bhi dhyan rakha hai.

## 9. Dashboard

Code: `services/dashboardService.js`, `frontend/js/pages/dashboard.js`

Poora dashboard **ek hi API** se bharta hai: `GET /api/dashboard/analytics`. Andar queries `Promise.all` se parallel chalti hain.

| SQL cheez | Kahan use hui |
|---|---|
| `COUNT()` | Total products, total transactions |
| `SUM()` | Total units, total value |
| `GROUP BY` | Category-wise stock aur value |
| `ORDER BY ... LIMIT 5` | Top-selling products |
| `JOIN` | Transaction ke saath product ka naam |
| `FILTER (WHERE ...)` | Ek hi query me IN aur OUT alag-alag ginna |
| `generate_series` | Jis din movement nahi hua us din bhi 0 dikhana |

Koi bhi number frontend me hardcoded nahi hai.

## 10. Validation aur errors

Code: `utils/validators.js`, `middleware/errorHandler.js`

Data teen jagah check hota hai: browser form, backend, aur database constraints. Browser wala check koi bhi bypass kar sakta hai, isliye backend wala sabse zaruri hai.

| Status | Matlab |
|---|---|
| 200 / 201 / 204 | Sab theek / naya ban gaya / delete ho gaya |
| 400 | Input galat hai |
| 401 | Login nahi hai |
| 404 | Nahi mila, ya aapka nahi hai |
| 409 | Takraav: stock kam hai ya username le liya gaya hai |
| 500 | Server ki galti. User ko simple message, details sirf server log me |

## 11. Frontend

Simple HTML, CSS aur JavaScript. Koi framework ya build step nahi.

| File | Kaam |
|---|---|
| `js/api.js` | Backend se baat karna aur token bhejna |
| `js/ui.js` | Popup, notification, loading, pagination |
| `js/layout.js` | Side menu (mobile par neeche ke tabs) aur login check |
| `js/stockForm.js` | Stock form, jo do pages me use hota hai |
| `js/reorder.js` | Reorder planner ka hisaab aur screen |
| `js/quickSearch.js` | Ctrl+K wala quick search |
| `js/importProducts.js`, `js/csv.js` | CSV file se products add karna, aur CSV banana |
| `js/theme.js` | Light/dark mode, page khulne se pehle lagta hai |
| `js/pages/*.js` | Har page ka apna code |

User ka likha text hamesha escape hota hai. Koi product ka naam `<script>` rakh de to wo text ki tarah dikhega, chalega nahi (XSS protection).

### Khaas features (inke liye backend me kuch nahi badla)

**Reorder planner** (Reports page). Batata hai kaunsa product kitne din me khatam hoga aur kitna mangwana hai.

```
roz ki bikri     = pichhle 30 din ke stock-out units / 30
kitne din chalega = available / roz ki bikri
order            = (roz ki bikri x aage ke din) + minimum stock - available
```

Example: LED Bulb 30 din me 50 bike, yani roz 1.67. Available 0, minimum 20. Agle 15 din ke liye order = 1.67 x 15 + 20 - 0 = 45.

Product 30 din se naya ho to utne hi din se divide karte hain jitne din purana hai, lekin kam se kam 7 se. Warna pehle din 10 bikne par lagega ki roz 10 bikte hain. Ye seedha average hai, isliye tyohar jaisi achanak badhi demand ise nahi pata. Isi wajah se quantity user badal sakta hai.

**Quick search** (Ctrl+K). Product ya page ka naam likho aur Enter dabao. `rice -5` likhne par stock-out form khulta hai jisme 5 pehle se bhara hota hai. Save user khud karta hai, taaki galti se stock na badle.

**CSV import** (Products page). Har row usi `POST /api/products` se jati hai jo form use karta hai, isliye validation ek hi jagah rehti hai. Jo row galat ho uska number aur wajah dikhti hai. Jis naam ka product pehle se hai wo skip hota hai, isliye file theek karke dobara import karna safe hai.

**Dark mode**. Saare colours CSS variables me hain. Dark mode sirf unki value badalta hai. Pasand `localStorage` me save hoti hai.

## 12. Interview me pooche ja sakne wale sawal

**Stock negative kyun nahi ho sakta?** Teen guard hain: `UPDATE` me condition, row lock, aur database ka `CHECK` constraint.

**JWT kyun, session kyun nahi?** Server ko login yaad nahi rakhna padta, token me hi user ID hai. Nuksan ye hai ki logout ke baad bhi token expire hone tak technically valid rahta hai, isliye expiry 8 ghante ki hai.

**Doosre ka product maangne par 403 ki jagah 404 kyun?** 403 se pata chal jata ki wo ID exist karti hai. 404 kuch nahi batata.

**Stock-out ki complexity kya hai?** Product primary key index se milta hai, isliye `O(log n)`. Product kitne bhi hon, ek hi row lock hoti hai.

**Reorder planner browser me kyun, backend me kyun nahi?** Maujooda API se hi sab data mil raha tha, isliye naya endpoint nahi chahiye tha. Nuksan ye hai ki browser ko 30 din ki saari stock-out entries mangwani padti hain. Data bahut badha to ye hisaab SQL ke `SUM ... GROUP BY product_id` me le jaunga.

**Bahut zyada data ho jaye to kya sudharoge?** Dashboard ke totals har baar poore user ke data par nikalte hain. Lakhon transactions hone par daily summary table ya materialized view banaunga.

# API reference

Base URL: `http://localhost:5000/api`

Requests and responses are JSON. Every route except register and login needs this header:

```
Authorization: Bearer <token>
```

Errors always have the same shape. `fields` appears only for validation errors.

```json
{ "error": { "message": "Price must be 0 or more, with up to 2 decimal places.", "fields": { "price": "..." } } }
```

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Not logged in, or the token is invalid or expired |
| 404 | Not found, or it belongs to another user |
| 409 | Conflict: username taken, or not enough stock |
| 429 | Too many failed login attempts |
| 500 | Server error (details are only in the server log) |
| 503 | The database is not running or is still starting |

## Authentication

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `username`, `password` | 201, `{ token, user }` |
| POST | `/auth/login` | `username`, `password` | 200, `{ token, user }` |
| GET | `/auth/me` | | `{ user }` |

Usernames are 3 to 30 letters, numbers or underscores and are not case-sensitive. Passwords are 8 to 72 characters. To log out, the client deletes its token.

## Products

| Method | Path | Notes |
|---|---|---|
| GET | `/products` | Query: `search`, `category`, `status` (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), `page`, `limit` (max 100) |
| GET | `/products/categories` | List of category names |
| GET | `/products/:id` | One product |
| POST | `/products` | Body below. Returns 201 |
| PUT | `/products/:id` | Same body without `quantity` |
| DELETE | `/products/:id` | Returns 204. Also deletes the product's stock history |

```json
{
  "name": "Basmati Rice 5 kg",
  "category": "Grocery",
  "description": "Long grain aged rice",
  "price": 549,
  "quantity": 60,
  "min_stock_level": 15
}
```

`description`, `quantity` and `min_stock_level` are optional. An opening `quantity` above 0 is recorded as a stock-in transaction. Sending `quantity` in a `PUT` returns 400.

List responses look like this:

```json
{ "items": [], "pagination": { "page": 1, "limit": 10, "total": 14, "pages": 2 } }
```

## Stock

| Method | Path | Notes |
|---|---|---|
| POST | `/products/:id/stock-in` | Body: `quantity`, optional `reason`. Returns 201 |
| POST | `/products/:id/stock-out` | Same body. Returns 409 if there is not enough stock |
| GET | `/products/:id/transactions` | History of one product |
| GET | `/transactions` | All transactions. Query: `search` (product name), `type` (`IN`, `OUT`), `page`, `limit` |

```json
{
  "product": { "id": 1, "name": "Basmati Rice 5 kg", "quantity": 50, "min_stock_level": 15, "status": "IN_STOCK" },
  "transaction": { "id": 57, "product_id": 1, "user_id": 1, "type": "OUT", "quantity": 10, "reason": "Counter sales", "created_at": "2026-12-19T06:30:00.000Z" }
}
```

## Reports

| Method | Path | Returns |
|---|---|---|
| GET | `/reports/low-stock` | `{ count, products }` where quantity is at or below the minimum |
| GET | `/reports/valuation` | `{ total_value, categories, products }` |

Add `?format=csv` to either one to download a CSV file.

## Dashboard

`GET /dashboard/analytics?days=30` (`days` can be 7, 14 or 30 and affects only `daily_movement`)

| Key | Contents |
|---|---|
| `summary` | `total_products`, `total_stock_quantity`, `total_inventory_value`, `low_stock_count`, `stock_in_transactions`, `stock_out_transactions`, `stock_in_units`, `stock_out_units` |
| `daily_movement` | One row per day: `date`, `stock_in`, `stock_out` |
| `top_stock_out_products` | Top 5 products by units out |
| `category_inventory` | Products, units and value per category |
| `low_stock_products` | The 5 products furthest below their minimum |
| `recent_transactions` | The latest 8 transactions |

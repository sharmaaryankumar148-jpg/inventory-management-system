-- Inventory Management System: database schema
-- IF NOT EXISTS ki wajah se ye file dobara chalane par purana data delete nahi hota.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL UNIQUE CHECK (username = lower(username)),
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         INTEGER       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name            VARCHAR(120)  NOT NULL CHECK (btrim(name) <> ''),
  category        VARCHAR(60)   NOT NULL CHECK (btrim(category) <> ''),
  description     VARCHAR(500),
  price           NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  -- Last line of defence: code me bug ho tab bhi stock negative nahi ja sakta.
  quantity        INTEGER       NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_stock_level INTEGER       NOT NULL DEFAULT 0 CHECK (min_stock_level >= 0),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  -- Neeche wali composite foreign key ke liye zaruri hai.
  UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  product_id INTEGER     NOT NULL,
  type       VARCHAR(3)  NOT NULL CHECK (type IN ('IN', 'OUT')),
  quantity   INTEGER     NOT NULL CHECK (quantity > 0),
  reason     VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- product_id + user_id saath me check hote hain, isliye ek user
  -- doosre user ke product par transaction bana hi nahi sakta.
  FOREIGN KEY (product_id, user_id) REFERENCES products (id, user_id) ON DELETE CASCADE
);

-- Indexes: jin columns par baar-baar filter ya sort hota hai.
CREATE INDEX IF NOT EXISTS idx_products_user_created  ON products (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_products_user_category ON products (user_id, category);
CREATE INDEX IF NOT EXISTS idx_tx_user_created        ON stock_transactions (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_tx_product_created     ON stock_transactions (product_id, created_at DESC, id DESC);

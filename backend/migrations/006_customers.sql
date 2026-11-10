-- 006: customer accounts (Google sign-in), saved addresses, wishlist, and orders linked to accounts.
-- Idempotent (runs on every start). Existing orders are untouched (customer_id stays NULL for them).

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub text NOT NULL UNIQUE,          -- Google account id (never changes)
  email text NOT NULL,
  name text,
  picture text,
  phone text,                               -- last phone used at checkout (10 digits)
  is_blocked boolean NOT NULL DEFAULT false, -- admin can block an account that places fake orders
  blocked_reason text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  last_login_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers (lower(email));

CREATE TABLE IF NOT EXISTS customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  label text,                               -- Home, Office, Maa's place…
  name text NOT NULL,
  phone text NOT NULL,
  alt_phone text,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON customer_addresses (customer_id);

CREATE TABLE IF NOT EXISTS wishlist_items (
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('product', 'combo')),
  item_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (customer_id, kind, item_id)
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_id);

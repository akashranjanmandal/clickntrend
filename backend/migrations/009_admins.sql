-- 009: admin accounts (email + password, then a one-time code sent by email).
-- Idempotent (runs on every start). Starting accounts are inserted once; their passwords
-- are stored only as bcrypt hashes. Change them from Admin → My admin account.

CREATE TABLE IF NOT EXISTS admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('super', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  password_changed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_email ON admins (lower(email));

-- One-time sign-in codes (only a hash of the code is stored)
CREATE TABLE IF NOT EXISTS admin_login_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_login_codes_admin ON admin_login_codes (admin_id, created_at DESC);

INSERT INTO admins (email, password_hash, role) VALUES
  ('gftdxgobt@gmail.com', '$2b$12$tLjuGodGjCIu5wgbEDIBcebI435CbyUyPcsuJlJzBN0EeQbYJmQnq', 'super'),
  ('care@gftd.in', '$2b$12$tLjuGodGjCIu5wgbEDIBcebI435CbyUyPcsuJlJzBN0EeQbYJmQnq', 'admin'),
  ('mondaljibak861@gmail.com', '$2b$12$tLjuGodGjCIu5wgbEDIBcebI435CbyUyPcsuJlJzBN0EeQbYJmQnq', 'admin')
ON CONFLICT DO NOTHING;

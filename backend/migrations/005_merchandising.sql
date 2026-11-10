-- 005: merchandising — highlight tags (New / Bestseller / …), occasions and recipients.
-- Idempotent (runs on every start). Existing products keep working: every new column has a default.

-- Highlight tags the admin sets: new, bestseller, trending, featured, limited
ALTER TABLE products ADD COLUMN IF NOT EXISTS highlights text[] NOT NULL DEFAULT '{}';
-- Optional end date for the highlight tags (e.g. "Limited" until the festival ends); NULL = no end
ALTER TABLE products ADD COLUMN IF NOT EXISTS highlight_until date;
-- Order inside the home-page sections (lower first)
ALTER TABLE products ADD COLUMN IF NOT EXISTS highlight_rank integer NOT NULL DEFAULT 100;
-- Occasion slugs (see the occasions table) and recipients (for-him, for-her, couples, …)
ALTER TABLE products ADD COLUMN IF NOT EXISTS occasions text[] NOT NULL DEFAULT '{}';
ALTER TABLE products ADD COLUMN IF NOT EXISTS recipients text[] NOT NULL DEFAULT '{}';

ALTER TABLE combos ADD COLUMN IF NOT EXISTS highlights text[] NOT NULL DEFAULT '{}';
ALTER TABLE combos ADD COLUMN IF NOT EXISTS highlight_until date;
ALTER TABLE combos ADD COLUMN IF NOT EXISTS highlight_rank integer NOT NULL DEFAULT 100;
ALTER TABLE combos ADD COLUMN IF NOT EXISTS occasions text[] NOT NULL DEFAULT '{}';
ALTER TABLE combos ADD COLUMN IF NOT EXISTS recipients text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_products_highlights ON products USING gin (highlights);
CREATE INDEX IF NOT EXISTS idx_products_occasions ON products USING gin (occasions);
CREATE INDEX IF NOT EXISTS idx_products_recipients ON products USING gin (recipients);
CREATE INDEX IF NOT EXISTS idx_combos_highlights ON combos USING gin (highlights);
CREATE INDEX IF NOT EXISTS idx_combos_occasions ON combos USING gin (occasions);

-- Occasions shown as "Shop by occasion" tiles. theme_id links a festival theme
-- (when that theme is on, its occasion is shown first on the home page).
CREATE TABLE IF NOT EXISTS occasions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  bn_name text,
  description text,
  image_url text,
  theme_id text,
  display_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- Starter occasions (only inserted once; the admin can rename, hide or add images)
INSERT INTO occasions (slug, name, bn_name, theme_id, display_order) VALUES
  ('birthday', 'Birthday', 'জন্মদিন', NULL, 10),
  ('anniversary', 'Anniversary', 'বিবাহবার্ষিকী', NULL, 20),
  ('wedding', 'Wedding', 'বিয়ে', NULL, 30),
  ('housewarming', 'Housewarming', 'গৃহপ্রবেশ', NULL, 40),
  ('thank-you', 'Thank You', 'ধন্যবাদ', NULL, 50),
  ('congratulations', 'Congratulations', 'অভিনন্দন', NULL, 60),
  ('durga-puja', 'Durga Puja', 'দুর্গাপূজা', 'durga-puja', 70),
  ('diwali', 'Kali Puja & Diwali', 'দীপাবলি', 'diwali', 80),
  ('bhai-phota', 'Bhai Phota', 'ভাইফোঁটা', 'bhai-phota', 90),
  ('christmas', 'Christmas', 'বড়দিন', 'christmas', 100),
  ('new-year', 'New Year', 'নতুন বছর', 'new-year', 110),
  ('saraswati-puja', 'Saraswati Puja', 'সরস্বতী পূজা', 'saraswati-puja', 120),
  ('valentines', 'Valentine''s Day', 'ভালোবাসা দিবস', 'valentines', 130),
  ('dol-jatra', 'Dol Jatra & Holi', 'দোলযাত্রা', 'dol-jatra', 140),
  ('poila-baisakh', 'Poila Baisakh', 'পয়লা বৈশাখ', 'poila-baisakh', 150),
  ('jamai-sasthi', 'Jamai Sasthi', 'জামাইষষ্ঠী', 'jamai-sasthi', 160),
  ('rakhi', 'Raksha Bandhan', 'রাখি', 'rakhi', 170),
  ('mothers-day', 'Mother''s Day', 'মাতৃ দিবস', 'mothers-day', 180),
  ('fathers-day', 'Father''s Day', 'পিতৃ দিবস', 'fathers-day', 190),
  ('eid', 'Eid', 'ঈদ', 'eid', 200)
ON CONFLICT (slug) DO NOTHING;

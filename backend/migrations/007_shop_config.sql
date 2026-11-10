-- 007: everything the shop filters by is managed from the admin panel (no hard-coded lists).
-- Idempotent (runs on every start). Seeds are inserted once; the admin can rename, hide, reorder or add more.

-- "Shop by recipient" (For Her, For Maa & Baba…)
CREATE TABLE IF NOT EXISTS recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  bn_name text,
  icon text,                 -- line-icon name from the admin icon picker
  image_url text,
  display_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
INSERT INTO recipients (slug, name, bn_name, icon, display_order) VALUES
  ('for-her', 'For Her', 'ওর জন্য', 'flower', 10),
  ('for-him', 'For Him', 'ওর জন্য', 'user', 20),
  ('couples', 'For Couples', 'জুটির জন্য', 'heart', 30),
  ('parents', 'For Maa & Baba', 'মা-বাবার জন্য', 'heart-handshake', 40),
  ('kids', 'For Kids', 'ছোটদের জন্য', 'baby', 50),
  ('friends', 'For Friends', 'বন্ধুর জন্য', 'smile', 60),
  ('colleagues', 'For Colleagues', 'সহকর্মীর জন্য', 'briefcase', 70)
ON CONFLICT (slug) DO NOTHING;

-- Highlight tags shown as ribbons and home sections (Bestseller, New…)
CREATE TABLE IF NOT EXISTS highlight_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  label text NOT NULL,       -- short ribbon text: "Bestseller"
  title text,                -- collection name: "Bestsellers"
  bn_name text,
  style text NOT NULL DEFAULT 'accent',  -- ribbon colour: accent | ink | emerald | rose | violet | amber | sky
  display_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
INSERT INTO highlight_tags (slug, label, title, bn_name, style, display_order) VALUES
  ('limited', 'Limited', 'Limited edition', 'সীমিত সংস্করণ', 'violet', 10),
  ('bestseller', 'Bestseller', 'Bestsellers', 'সবার পছন্দ', 'accent', 20),
  ('trending', 'Trending', 'Trending now', 'এখন জনপ্রিয়', 'rose', 30),
  ('new', 'New', 'New arrivals', 'নতুন এসেছে', 'emerald', 40),
  ('featured', 'Editor’s pick', 'Editor’s picks', 'আমাদের বাছাই', 'ink', 50)
ON CONFLICT (slug) DO NOTHING;

-- Occasions get a line icon too
ALTER TABLE occasions ADD COLUMN IF NOT EXISTS icon text;
UPDATE occasions SET icon = CASE slug
  WHEN 'birthday' THEN 'cake' WHEN 'anniversary' THEN 'gem' WHEN 'wedding' THEN 'crown' WHEN 'housewarming' THEN 'home'
  WHEN 'thank-you' THEN 'heart-handshake' WHEN 'congratulations' THEN 'award' WHEN 'durga-puja' THEN 'flower'
  WHEN 'diwali' THEN 'flame' WHEN 'bhai-phota' THEN 'lamp' WHEN 'christmas' THEN 'snowflake' WHEN 'new-year' THEN 'sparkles'
  WHEN 'saraswati-puja' THEN 'book' WHEN 'valentines' THEN 'heart' WHEN 'dol-jatra' THEN 'palette' WHEN 'poila-baisakh' THEN 'sun'
  WHEN 'jamai-sasthi' THEN 'leaf' WHEN 'rakhi' THEN 'star' WHEN 'mothers-day' THEN 'flower' WHEN 'fathers-day' THEN 'award'
  WHEN 'eid' THEN 'moon' ELSE 'gift' END
WHERE icon IS NULL;

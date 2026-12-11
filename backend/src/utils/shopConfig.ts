import { pool } from './db';
import { cleanText } from './validate';

/**
 * Shop settings the admin edits (stored in site_settings): price ranges for the shop filter and
 * the home page sections — their order, visibility and wording. Defaults below are used until saved.
 */
export interface PriceBand { label: string; min: number | null; max: number | null }
export interface HomeSection {
  id: string;
  visible: boolean;
  eyebrow?: string; title?: string; text?: string; link_label?: string;
  /** Hand-picked items for a row (used by the Gift combos row) */
  items?: { kind: 'product' | 'combo'; id: string }[];
}
export interface ShopSettings {
  /** One line at the very top of the site (empty = hidden) */
  announcement: string;
  /** Small "S. from Behala bought …" notices from real recent orders */
  purchase_toasts: boolean;
  price_bands: PriceBand[];
  home_sections: HomeSection[];
}

/** Every section the home page knows how to draw, in default order */
export const HOME_SECTION_IDS = [
  'bestseller', 'occasions', 'spotlight', 'new', 'categories', 'trending', 'featured', 'recipients', 'combos', 'limited', 'reviews',
] as const;

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  price_bands: [
    { label: 'Under ₹299', min: null, max: 299 },
    { label: '₹300 – ₹499', min: 300, max: 499 },
    { label: '₹500 – ₹999', min: 500, max: 999 },
    { label: '₹1,000 & above', min: 1000, max: null },
  ],
  announcement: 'Free shipping on orders above ₹{free_above}',
  purchase_toasts: true,
  home_sections: [
    { id: 'bestseller', visible: true, eyebrow: 'Bestsellers', title: 'Most loved gifts', link_label: 'Shop bestsellers' },
    { id: 'occasions', visible: true, eyebrow: 'Shop by occasion', title: 'Find a gift for the moment', link_label: 'All gifts' },
    { id: 'spotlight', visible: true, title: '{occasion} gifts', link_label: 'See all' },
    { id: 'new', visible: true, eyebrow: 'New arrivals', title: 'Just added', link_label: 'See what’s new' },
    { id: 'categories', visible: true, eyebrow: 'Shop by type', title: 'Browse by product', link_label: 'Browse everything' },
    { id: 'trending', visible: true, eyebrow: 'Trending', title: 'Popular right now', link_label: 'See trending' },
    { id: 'featured', visible: true, eyebrow: 'Editor’s picks', title: 'Our picks', link_label: 'All picks' },
    { id: 'recipients', visible: true, eyebrow: 'Shop by recipient', title: 'Who is it for?' },
    { id: 'combos', visible: true, eyebrow: 'Gift combos', title: 'Gift combos', link_label: 'All combos',
      text: 'Build your own combo: 10% off 3 items, 15% off 5, 25% off 6 and 30% off 10 or more.' },
    { id: 'limited', visible: true, eyebrow: 'Limited edition', title: 'Available for a short time', link_label: 'Shop limited' },
    { id: 'reviews', visible: true, eyebrow: 'Reviews', title: 'What customers say' },
  ],
};

const num = (v: any) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));

/** Cleans admin input; unknown sections are dropped and missing ones keep their defaults (hidden sections stay hidden) */
export function normaliseShopSettings(v: any): ShopSettings {
  const announcement = typeof v?.announcement === 'string' ? v.announcement.trim().slice(0, 140) : DEFAULT_SHOP_SETTINGS.announcement;
  const bands = (Array.isArray(v?.price_bands) ? v.price_bands : DEFAULT_SHOP_SETTINGS.price_bands)
    .map((b: any) => ({ label: cleanText(b?.label, 40) || '', min: num(b?.min), max: num(b?.max) }))
    .filter((b: PriceBand) => b.label && (b.min !== null || b.max !== null) && (b.min === null || b.max === null || b.min <= b.max))
    .slice(0, 10);

  const stored: any[] = Array.isArray(v?.home_sections) ? v.home_sections : [];
  const seen = new Set<string>();
  const sections: HomeSection[] = [];
  for (const s of stored) {
    // Built-in sections, plus one row per highlight tag the admin created (its slug)
    if (typeof s?.id !== 'string' || !/^[a-z0-9-]{2,40}$/.test(s.id) || seen.has(s.id)) continue;
    seen.add(s.id);
    const d: HomeSection = DEFAULT_SHOP_SETTINGS.home_sections.find(x => x.id === s.id) || { id: s.id, visible: true };
    const t = (k: string, max: number) => (typeof s[k] === 'string' ? s[k].trim().slice(0, max) : (d as any)[k]);
    sections.push({
      id: s.id, visible: s.visible !== false,
      eyebrow: t('eyebrow', 60), title: t('title', 120), text: t('text', 600), link_label: t('link_label', 40),
      ...(Array.isArray(s.items) ? { items: s.items
        .filter((i: any) => (i?.kind === 'product' || i?.kind === 'combo') && /^[0-9a-f-]{36}$/i.test(String(i?.id)))
        .slice(0, 24).map((i: any) => ({ kind: i.kind, id: i.id })) } : {}),
    });
  }
  for (const d of DEFAULT_SHOP_SETTINGS.home_sections) if (!seen.has(d.id)) sections.push(d);
  return { announcement, purchase_toasts: v?.purchase_toasts !== false, price_bands: bands, home_sections: sections };
}

export async function getShopSettings(): Promise<ShopSettings> {
  const { rows } = await pool.query(`SELECT value FROM site_settings WHERE key = 'shop'`);
  return rows[0]?.value ? normaliseShopSettings(rows[0].value) : DEFAULT_SHOP_SETTINGS;
}

/** Admin-managed lists (occasions, recipients, highlight tags) */
export async function getShopLists(includeHidden = false) {
  const where = includeHidden ? '' : 'WHERE is_active = true';
  const [occasions, recipients, highlights] = await Promise.all([
    pool.query(`SELECT * FROM occasions ${where} ORDER BY display_order, name`),
    pool.query(`SELECT * FROM recipients ${where} ORDER BY display_order, name`),
    pool.query(`SELECT * FROM highlight_tags ${where} ORDER BY display_order, label`),
  ]);
  return { occasions: occasions.rows, recipients: recipients.rows, highlights: highlights.rows };
}

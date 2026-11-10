/** Shop vocabulary types. The lists themselves (occasions, recipients, highlight tags) come from the admin panel. */

export interface Occasion {
  id: string; slug: string; name: string; description?: string | null; image_url?: string | null; image_fit?: 'cover' | 'contain'; icon?: string | null;
  theme_id?: string | null; display_order: number; is_active: boolean; item_count?: number;
}
export interface Recipient {
  id: string; slug: string; name: string; icon?: string | null; image_url?: string | null; image_fit?: 'cover' | 'contain';
  display_order: number; is_active: boolean; item_count?: number;
}
export interface HighlightTag {
  id: string; slug: string; label: string; title?: string | null; style: string; display_order: number; is_active: boolean;
}
export interface PriceBand { label: string; min: number | null; max: number | null }
export interface HomeSection { id: string; visible: boolean; eyebrow?: string; title?: string; text?: string; link_label?: string; items?: { kind: 'product' | 'combo'; id: string }[] }

/** Ribbon colours an admin can pick for a highlight tag */
export const HIGHLIGHT_STYLE_CLASS: Record<string, string> = {
  accent: 'bg-theme-accent text-theme-on-accent',
  ink: 'bg-theme-ink text-white',
  emerald: 'bg-emerald-600 text-white',
  rose: 'bg-rose-600 text-white',
  violet: 'bg-violet-700 text-white',
  amber: 'bg-amber-500 text-black',
  sky: 'bg-sky-600 text-white',
};

/** A product or combo as the home-page sections deliver it (/api/merch/home) */
export interface ShowcaseItem {
  kind: 'product' | 'combo';
  id: string; name: string; image_url: string | null; additional_images: string[];
  price: number; original_price: number | null; is_customizable: boolean;
  categories: string[]; highlights: string[]; occasions: string[]; recipients: string[];
  created_at: string; sold: number; rating: number | null; review_count: number;
}

/** Shop links with filters (the Products page reads these query params) */
export const shopLink = {
  occasion: (slug: string) => `/products?occasion=${encodeURIComponent(slug)}`,
  recipient: (slug: string) => `/products?for=${encodeURIComponent(slug)}`,
  category: (name: string) => `/products?category=${encodeURIComponent(name)}`,
  highlight: (slug: string) => `/products?tag=${encodeURIComponent(slug)}`,
};

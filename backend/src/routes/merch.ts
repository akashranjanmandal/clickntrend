import express from 'express';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';
import { isUuid, cleanText } from '../utils/validate';
import { getCurrentTheme, THEME_IDS } from '../utils/themeSettings';
import { activeHighlights } from '../utils/highlights';
import { getShopLists, getShopSettings, normaliseShopSettings } from '../utils/shopConfig';
import { getShippingSettings } from '../utils/shippingSettings';

/**
 * Merchandising: highlight tags, occasions, recipients (all admin-managed lists),
 * shop settings (price ranges, home sections) and real purchase counts.
 */
const router = express.Router();

const slugList = (v: any, allowed?: string[], max = 20) =>
  (Array.isArray(v) ? v : [])
    .map(s => String(s).trim().toLowerCase())
    .filter(s => /^[a-z0-9-]{2,40}$/.test(s) && (!allowed || allowed.includes(s)))
    .filter((s, i, a) => a.indexOf(s) === i)
    .slice(0, max);

// Units sold per product / combo in the last N days, from real orders (cancelled ones excluded)
const SOLD_SQL = `
  SELECT COALESCE(item->>'product_id', regexp_replace(item->>'id', '^combo-', '')) AS ref,
         SUM(GREATEST(COALESCE((item->>'quantity')::int, 1), 1))::int AS units,
         COUNT(DISTINCT o.id)::int AS orders,
         MAX(o.created_at) AS last_at
  FROM orders o, jsonb_array_elements(o.items) AS item
  WHERE o.created_at > NOW() - make_interval(days => $1)
    AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
  GROUP BY 1`;

// ── Public ────────────────────────────────────────────────────────────────────

/** Lists and settings the menus, filters and home page are built from */
router.get('/config', async (_req, res) => {
  try {
    const [lists, settings, shipping] = await Promise.all([getShopLists(), getShopSettings(), getShippingSettings()]);
    // {free_above} / {charge} in the top-bar text follow the shipping rules automatically
    const announcement = settings.announcement.replace(/\{free_above\}/g, String(shipping.free_above)).replace(/\{charge\}/g, String(shipping.charge));
    res.json({ ...lists, ...settings, announcement, shipping });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Everything the home page needs to build its sections in one request */
router.get('/home', async (req, res) => {
  try {
    const [products, combos, lists, sold, current] = await Promise.all([
      pool.query(`SELECT p.*, COALESCE(array_agg(DISTINCT c.name) FILTER (WHERE c.id IS NOT NULL), '{}') AS category_names
                  FROM products p
                  LEFT JOIN product_categories pc ON pc.product_id = p.id
                  LEFT JOIN categories c ON c.id = pc.category_id
                  WHERE p.is_active = true GROUP BY p.id`),
      pool.query(`SELECT c.*, COALESCE(SUM(p.price * cp.quantity), 0) AS mrp
                  FROM combos c LEFT JOIN combo_products cp ON cp.combo_id = c.id LEFT JOIN products p ON p.id = cp.product_id
                  WHERE c.is_active = true GROUP BY c.id`),
      getShopLists(),
      pool.query(SOLD_SQL, [60]),
      getCurrentTheme(),
    ]);
    const soldBy = new Map(sold.rows.map((r: any) => [r.ref, r.units]));
    const ratings = await pool.query(
      `SELECT product_id, ROUND(AVG(rating)::numeric, 1)::float AS rating, COUNT(*)::int AS count
       FROM reviews WHERE is_approved = true GROUP BY product_id`);
    const ratingBy = new Map(ratings.rows.map((r: any) => [r.product_id, r]));

    const items = [
      ...products.rows.map((p: any) => ({
        kind: 'product' as const, id: p.id, name: p.name, image_url: p.image_url, additional_images: p.additional_images || [],
        price: Number(p.price) || 0, original_price: p.original_price != null ? Number(p.original_price) : null,
        is_customizable: p.is_customizable, categories: p.category_names, gender: p.gender,
        highlights: activeHighlights(p), rank: p.highlight_rank, occasions: p.occasions || [], recipients: p.recipients || [],
        created_at: p.created_at, sold: soldBy.get(p.id) || 0,
        rating: ratingBy.get(p.id)?.rating || null, review_count: ratingBy.get(p.id)?.count || 0,
      })),
      ...combos.rows.map((c: any) => ({
        kind: 'combo' as const, id: c.id, name: c.name, image_url: c.image_url, additional_images: c.additional_images || [],
        price: c.discount_price != null ? Number(c.discount_price) : Number(c.mrp), original_price: Number(c.mrp) || null,
        is_customizable: false, categories: [], gender: null,
        highlights: activeHighlights(c), rank: c.highlight_rank, occasions: c.occasions || [], recipients: c.recipients || [],
        created_at: c.created_at, sold: soldBy.get(c.id) || 0, rating: null, review_count: 0,
      })),
    ];
    const byRank = (a: any, b: any) => a.rank - b.rank || +new Date(b.created_at) - +new Date(a.created_at);

    // One section per active highlight tag. "new" and "bestseller" fall back to real data when nothing is tagged.
    const sections: Record<string, any[]> = {};
    for (const tag of lists.highlights) {
      let list = items.filter(i => i.highlights.includes(tag.slug)).sort(byRank);
      if (!list.length && tag.slug === 'new') list = [...items].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      if (!list.length && tag.slug === 'bestseller') list = items.filter(i => i.sold > 0).sort((a, b) => b.sold - a.sold);
      sections[tag.slug] = list.slice(0, 12);
    }

    const occasionList = lists.occasions.map((o: any) => ({ ...o, item_count: items.filter(i => i.occasions.includes(o.slug)).length }));
    // The festival theme that is on decides the spotlight occasion (?theme= lets the admin preview another)
    const previewTheme = (THEME_IDS as readonly string[]).includes(String(req.query.theme)) ? String(req.query.theme) : null;
    const spotlightTheme = previewTheme || current.theme;
    const spotlight = occasionList.find((o: any) => o.theme_id === spotlightTheme) || null;

    res.json({
      theme: current.theme,
      sections,
      highlights: lists.highlights,
      occasions: occasionList,
      spotlight: spotlight && { ...spotlight, items: items.filter(i => i.occasions.includes(spotlight.slug)).sort(byRank).slice(0, 12) },
      recipients: lists.recipients.map((r: any) => ({ ...r, item_count: items.filter(i => i.recipients.includes(r.slug)).length })),
    });
  } catch (error: any) {
    console.error('Error building home sections:', error);
    res.status(500).json({ error: error.message });
  }
});

/** Search box: products, combos, product types, occasions and recipients in one call */
router.get('/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    if (q.length < 2) return res.json({ products: [], combos: [], categories: [], occasions: [], recipients: [] });
    const like = `%${q.replace(/[%_\\]/g, m => `\\${m}`)}%`;
    const [products, combos, categories, occasions, recipients] = await Promise.all([
      pool.query(
        `SELECT p.id, p.name, p.image_url, p.price, p.original_price,
                (SELECT c.name FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.product_id = p.id LIMIT 1) AS category
         FROM products p
         WHERE p.is_active AND (p.name ILIKE $1 OR p.description ILIKE $1 OR EXISTS (
           SELECT 1 FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.product_id = p.id AND c.name ILIKE $1))
         ORDER BY (p.name ILIKE $2) DESC, p.highlight_rank, p.created_at DESC LIMIT 6`, [like, `${q}%`]),
      pool.query(`SELECT id, name, image_url, discount_price AS price FROM combos WHERE is_active AND (name ILIKE $1 OR description ILIKE $1) ORDER BY created_at DESC LIMIT 4`, [like]),
      pool.query(`SELECT id, name, image_url FROM categories WHERE is_active AND name ILIKE $1 ORDER BY display_order LIMIT 4`, [like]),
      pool.query(`SELECT id, slug, name, icon FROM occasions WHERE is_active AND name ILIKE $1 ORDER BY display_order LIMIT 4`, [like]),
      pool.query(`SELECT id, slug, name, icon FROM recipients WHERE is_active AND name ILIKE $1 ORDER BY display_order LIMIT 3`, [like]),
    ]);
    const num = (v: any) => (v != null ? Number(v) : null);
    res.json({
      products: products.rows.map((r: any) => ({ ...r, price: num(r.price), original_price: num(r.original_price) })),
      combos: combos.rows.map((r: any) => ({ ...r, price: num(r.price) })),
      categories: categories.rows, occasions: occasions.rows, recipients: recipients.rows,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/occasions', async (_req, res) => {
  try {
    res.json((await getShopLists()).occasions);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Real purchase activity for one product or combo (product page badge + popups) */
router.get('/activity/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) return res.status(400).json({ error: 'Invalid id' });
    const { rows } = await pool.query(`SELECT * FROM (${SOLD_SQL}) s WHERE s.ref = $2`, [7, id]);
    const week = rows[0];
    res.json({ week_units: week?.units || 0, week_orders: week?.orders || 0, last_order_at: week?.last_at || null });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Recent real purchases for the "Someone in Behala just bought…" popup — first-name initial + city only */
router.get('/recent-purchases', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.created_at, o.shipping_city, o.customer_name, item->>'name' AS item_name,
              COALESCE(item->>'product_id', regexp_replace(item->>'id', '^combo-', '')) AS ref,
              item->>'image_url' AS image_url
       FROM orders o, jsonb_array_elements(o.items) AS item
       WHERE o.created_at > NOW() - INTERVAL '14 days'
         AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
       ORDER BY o.created_at DESC LIMIT 12`);
    res.json(rows.map((r: any) => ({
      who: r.customer_name ? `${String(r.customer_name).trim().charAt(0).toUpperCase()}.` : 'Someone',
      city: cleanText(r.shipping_city, 40) || 'Kolkata',
      item_name: r.item_name,
      ref: isUuid(r.ref || '') ? r.ref : null,
      image_url: r.image_url || null,
      at: r.created_at,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Admin: tagging products and combos ───────────────────────────────────────

router.get('/admin/items', requireAuth, async (_req, res) => {
  try {
    const [products, combos, sold, lists] = await Promise.all([
      pool.query(`SELECT id, name, image_url, price, is_active, highlights, highlight_until, highlight_rank, occasions, recipients, created_at FROM products ORDER BY created_at DESC`),
      pool.query(`SELECT id, name, image_url, discount_price AS price, is_active, highlights, highlight_until, highlight_rank, occasions, recipients, created_at FROM combos ORDER BY created_at DESC`),
      pool.query(SOLD_SQL, [30]),
      getShopLists(true),
    ]);
    const soldBy = new Map(sold.rows.map((r: any) => [r.ref, r.units]));
    const shape = (kind: 'product' | 'combo') => (r: any) => ({
      kind, ...r, price: r.price != null ? Number(r.price) : null,
      highlight_until: r.highlight_until ? new Date(r.highlight_until).toISOString().slice(0, 10) : null,
      sold_30d: soldBy.get(r.id) || 0,
    });
    res.json({ items: [...products.rows.map(shape('product')), ...combos.rows.map(shape('combo'))], ...lists });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/admin/:kind(product|combo)/:id', requireAuth, async (req, res) => {
  try {
    const { kind, id } = req.params;
    if (!isUuid(id)) return res.status(400).json({ error: 'Invalid id' });
    const lists = await getShopLists(true);
    const { highlights, highlight_until, highlight_rank, occasions, recipients } = req.body || {};
    const until = highlight_until && /^\d{4}-\d{2}-\d{2}$/.test(highlight_until) ? highlight_until : null;
    const rank = Number.isInteger(Number(highlight_rank)) ? Math.max(0, Math.min(1000, Number(highlight_rank))) : 100;
    const table = kind === 'product' ? 'products' : 'combos';
    const { rows } = await pool.query(
      `UPDATE ${table} SET highlights = $1, highlight_until = $2, highlight_rank = $3, occasions = $4, recipients = $5, updated_at = NOW()
       WHERE id = $6 RETURNING id, highlights, highlight_until, highlight_rank, occasions, recipients`,
      [
        slugList(highlights, lists.highlights.map((h: any) => h.slug)), until, rank,
        slugList(occasions, lists.occasions.map((o: any) => o.slug), 30),
        slugList(recipients, lists.recipients.map((r: any) => r.slug)), id,
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    res.json({ success: true, item: rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Admin: shop settings (price ranges, home sections) ───────────────────────

router.get('/admin/settings', requireAuth, async (_req, res) => {
  try {
    res.json(await getShopSettings());
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/admin/settings', requireAuth, async (req, res) => {
  try {
    const value = normaliseShopSettings(req.body);
    await pool.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('shop', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [JSON.stringify(value)]);
    res.json(value);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Admin: the three managed lists (occasions, recipients, highlight tags) ────

const HIGHLIGHT_STYLES = ['accent', 'ink', 'emerald', 'rose', 'violet', 'amber', 'sky'];
const imageUrl = (v: any) => (typeof v === 'string' && /^https?:\/\//.test(v) ? v.slice(0, 500) : null);
const order = (v: any) => (Number.isInteger(Number(v)) ? Number(v) : 100);
const imageFit = (v: any) => (v === 'contain' ? 'contain' : 'cover');
const iconName = (v: any) => (typeof v === 'string' && /^[a-z0-9-]{2,30}$/.test(v) ? v : null);

const LISTS: Record<string, { table: string; column: 'occasions' | 'recipients' | 'highlights'; nameField: string; fields: (b: any) => Record<string, any> }> = {
  occasions: {
    table: 'occasions', column: 'occasions', nameField: 'name',
    fields: b => ({
      name: cleanText(b.name, 60), bn_name: cleanText(b.bn_name, 60), description: cleanText(b.description, 300),
      image_url: imageUrl(b.image_url), image_fit: imageFit(b.image_fit), icon: iconName(b.icon),
      theme_id: typeof b.theme_id === 'string' && (THEME_IDS as readonly string[]).includes(b.theme_id) ? b.theme_id : null,
      display_order: order(b.display_order), is_active: b.is_active !== false,
    }),
  },
  recipients: {
    table: 'recipients', column: 'recipients', nameField: 'name',
    fields: b => ({
      name: cleanText(b.name, 60), bn_name: cleanText(b.bn_name, 60), icon: iconName(b.icon), image_url: imageUrl(b.image_url),
      image_fit: imageFit(b.image_fit), display_order: order(b.display_order), is_active: b.is_active !== false,
    }),
  },
  highlights: {
    table: 'highlight_tags', column: 'highlights', nameField: 'label',
    fields: b => ({
      label: cleanText(b.label, 30), title: cleanText(b.title, 60), bn_name: cleanText(b.bn_name, 60),
      style: HIGHLIGHT_STYLES.includes(b.style) ? b.style : 'accent',
      display_order: order(b.display_order), is_active: b.is_active !== false,
    }),
  },
};
const toSlug = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** Home row picker: exactly these products/combos carry the tag (others lose it) */
router.put('/admin/highlights/:slug/items', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    const slug = String(req.params.slug);
    const tag = await client.query('SELECT 1 FROM highlight_tags WHERE slug = $1', [slug]);
    if (!tag.rows.length) return res.status(404).json({ error: 'Tag not found' });
    const items: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 60) : [];
    const ids = (kind: string) => items.filter(i => i?.kind === kind && isUuid(i?.id)).map(i => i.id);
    await client.query('BEGIN');
    for (const [table, kind] of [['products', 'product'], ['combos', 'combo']] as const) {
      const keep = ids(kind);
      await client.query(`UPDATE ${table} SET highlights = array_remove(highlights, $1) WHERE $1 = ANY(highlights) AND NOT (id = ANY($2::uuid[]))`, [slug, keep]);
      await client.query(`UPDATE ${table} SET highlights = array_append(highlights, $1) WHERE id = ANY($2::uuid[]) AND NOT ($1 = ANY(highlights))`, [slug, keep]);
      // Picker order = row order
      for (let i = 0; i < keep.length; i++) await client.query(`UPDATE ${table} SET highlight_rank = $1 WHERE id = $2`, [i + 1, keep[i]]);
    }
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (error: any) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

router.get('/admin/lists', requireAuth, async (_req, res) => {
  try {
    res.json({ ...(await getShopLists(true)), highlight_styles: HIGHLIGHT_STYLES, themes: THEME_IDS });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/admin/:list(occasions|recipients|highlights)', requireAuth, async (req, res) => {
  try {
    const cfg = LISTS[req.params.list];
    const f = cfg.fields(req.body || {});
    const name = f[cfg.nameField];
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const slug = toSlug(cleanText(req.body?.slug, 40) || name);
    if (slug.length < 2) return res.status(400).json({ error: 'Please include English letters or numbers in the name — it becomes the web link' });
    const cols = Object.keys(f);
    const { rows } = await pool.query(
      `INSERT INTO ${cfg.table} (slug, ${cols.join(', ')}) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')}) RETURNING *`,
      [slug, ...Object.values(f)]);
    res.json(rows[0]);
  } catch (error: any) {
    if (error.code === '23505') return res.status(409).json({ error: 'One with this name already exists' });
    res.status(500).json({ error: error.message });
  }
});

router.put('/admin/:list(occasions|recipients|highlights)/:id', requireAuth, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const cfg = LISTS[req.params.list];
    const f = cfg.fields(req.body || {});
    if (!f[cfg.nameField]) return res.status(400).json({ error: 'Name is required' });
    const cols = Object.keys(f);
    const { rows } = await pool.query(
      `UPDATE ${cfg.table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}, updated_at = NOW() WHERE id = $${cols.length + 1} RETURNING *`,
      [...Object.values(f), req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/admin/:list(occasions|recipients|highlights)/:id', requireAuth, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const cfg = LISTS[req.params.list];
    const { rows } = await pool.query(`DELETE FROM ${cfg.table} WHERE id = $1 RETURNING slug`, [req.params.id]);
    if (rows.length) {
      // Untag products/combos so no stale slugs remain
      for (const t of ['products', 'combos']) {
        await pool.query(`UPDATE ${t} SET ${cfg.column} = array_remove(${cfg.column}, $1) WHERE $1 = ANY(${cfg.column})`, [rows[0].slug]);
      }
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

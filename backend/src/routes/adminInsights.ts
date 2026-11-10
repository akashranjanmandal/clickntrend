import express from 'express';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';

/** Admin dashboard numbers and the admin-wide search box. All figures are calculated by the database. */
const router = express.Router();

// Orders that count as sales: anything not cancelled or refunded
const LIVE = `COALESCE(status, '') NOT IN ('cancelled', 'refunded')`;

router.get('/dashboard', requireAuth, async (_req, res) => {
  try {
    const [totals, daily, top, low, counts, customers, recent] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE ${LIVE} AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')::int AS today_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE ${LIVE} AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'), 0)::float AS today_revenue,
          COUNT(*) FILTER (WHERE ${LIVE} AND created_at > NOW() - INTERVAL '7 days')::int AS week_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE ${LIVE} AND created_at > NOW() - INTERVAL '7 days'), 0)::float AS week_revenue,
          COUNT(*) FILTER (WHERE ${LIVE} AND created_at > NOW() - INTERVAL '30 days')::int AS month_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE ${LIVE} AND created_at > NOW() - INTERVAL '30 days'), 0)::float AS month_revenue,
          COALESCE(SUM(total_amount) FILTER (WHERE ${LIVE} AND created_at <= NOW() - INTERVAL '30 days' AND created_at > NOW() - INTERVAL '60 days'), 0)::float AS prev_month_revenue,
          COUNT(*)::int AS all_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE ${LIVE}), 0)::float AS all_revenue
        FROM orders`),
      pool.query(`
        SELECT to_char(d::date, 'YYYY-MM-DD') AS date,
               COALESCE(COUNT(o.id), 0)::int AS orders,
               COALESCE(SUM(o.total_amount), 0)::float AS revenue
        FROM generate_series((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 13, (NOW() AT TIME ZONE 'Asia/Kolkata')::date, '1 day') d
        LEFT JOIN orders o ON (o.created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
        GROUP BY d ORDER BY d`),
      pool.query(`
        SELECT COALESCE(item->>'product_id', item->>'id') AS ref, MAX(item->>'name') AS name, MAX(item->>'image_url') AS image_url,
               SUM(GREATEST(COALESCE((item->>'quantity')::int, 1), 1))::int AS units
        FROM orders o, jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) item
        WHERE o.created_at > NOW() - INTERVAL '30 days' AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
        GROUP BY 1 ORDER BY units DESC LIMIT 5`),
      pool.query(`SELECT id, name, image_url, stock_quantity FROM products WHERE is_active AND stock_quantity <= 5 ORDER BY stock_quantity, name LIMIT 8`),
      pool.query(`SELECT COALESCE(status, 'pending') AS status, COUNT(*)::int AS n FROM orders GROUP BY 1`),
      pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS new_week, COUNT(*) FILTER (WHERE is_blocked)::int AS blocked FROM customers`),
      pool.query(`SELECT id, custom_order_id, customer_name, total_amount::float AS total_amount, status, payment_method, payment_status, created_at FROM orders ORDER BY created_at DESC LIMIT 6`),
    ]);
    const t = totals.rows[0];
    res.json({
      today: { orders: t.today_orders, revenue: t.today_revenue },
      week: { orders: t.week_orders, revenue: t.week_revenue },
      month: { orders: t.month_orders, revenue: t.month_revenue, previous_revenue: t.prev_month_revenue },
      all: { orders: t.all_orders, revenue: t.all_revenue },
      daily: daily.rows,
      top_products: top.rows,
      low_stock: low.rows,
      order_status: Object.fromEntries(counts.rows.map((r: any) => [r.status, r.n])),
      customers: customers.rows[0],
      recent_orders: recent.rows,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Orders per status, for the filter chips (same search / date filters as the list) */
router.get('/order-counts', requireAuth, async (req, res) => {
  try {
    const conditions: string[] = [];
    const params: any[] = [];
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { params.push(`%${search}%`); conditions.push(`(customer_name ILIKE $${params.length} OR customer_email ILIKE $${params.length} OR customer_phone ILIKE $${params.length} OR custom_order_id ILIKE $${params.length})`); }
    const from = String(req.query.date_from || ''), to = String(req.query.date_to || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { params.push(from); conditions.push(`(created_at AT TIME ZONE 'Asia/Kolkata')::date >= $${params.length}::date`); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { params.push(to); conditions.push(`(created_at AT TIME ZONE 'Asia/Kolkata')::date <= $${params.length}::date`); }
    const pm = String(req.query.payment_method || '');
    if (pm === 'cod' || pm === 'online') { params.push(pm); conditions.push(`payment_method = $${params.length}`); }
    const { rows } = await pool.query(
      `SELECT COALESCE(status, 'pending') AS status, COUNT(*)::int AS n FROM orders ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''} GROUP BY 1`, params);
    const counts: Record<string, number> = { all: 0 };
    rows.forEach((r: any) => { counts[r.status] = r.n; counts.all += r.n; });
    res.json(counts);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** One search for everything: orders, products, combos, customers, coupons */
router.get('/search', requireAuth, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    if (q.length < 2) return res.json({ orders: [], products: [], combos: [], customers: [], coupons: [] });
    const like = `%${q.replace(/[%_\\]/g, m => `\\${m}`)}%`;
    const [orders, products, combos, customers, coupons] = await Promise.all([
      pool.query(`SELECT id, custom_order_id, customer_name, customer_phone, total_amount::float AS total_amount, status, created_at FROM orders
                  WHERE custom_order_id ILIKE $1 OR customer_name ILIKE $1 OR customer_phone ILIKE $1 OR customer_email ILIKE $1 OR tracking_number ILIKE $1
                  ORDER BY created_at DESC LIMIT 6`, [like]),
      pool.query(`SELECT id, name, sku, price::float AS price, image_url, is_active, stock_quantity FROM products WHERE name ILIKE $1 OR sku ILIKE $1 ORDER BY name LIMIT 6`, [like]),
      pool.query(`SELECT id, name, image_url, is_active FROM combos WHERE name ILIKE $1 ORDER BY name LIMIT 4`, [like]),
      pool.query(`SELECT id, name, email, phone, is_blocked FROM customers WHERE name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1 ORDER BY last_login_at DESC LIMIT 4`, [like]),
      pool.query(`SELECT id, code, is_active FROM coupons WHERE code ILIKE $1 ORDER BY code LIMIT 3`, [like]),
    ]);
    res.json({ orders: orders.rows, products: products.rows, combos: combos.rows, customers: customers.rows, coupons: coupons.rows });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

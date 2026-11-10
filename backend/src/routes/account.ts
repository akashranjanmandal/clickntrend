import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import config from '../config';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';
import { currentCustomer, requireCustomer } from '../middleware/customer';
import { signToken, setCustomerCookie, clearCustomerCookie, tokensEnabled } from '../utils/tokens';
import { isUuid, cleanText } from '../utils/validate';

/** Customer accounts: Google sign-in, profile, saved addresses, wishlist and order history */
const router = express.Router();
const google = new OAuth2Client();

const publicUser = (c: any) => c && ({ id: c.id, email: c.email, name: c.name, picture: c.picture, phone: c.phone });
const digits = (v: any) => String(v ?? '').replace(/\D/g, '');

// ── Sign-in ───────────────────────────────────────────────────────────────────

/** Settings the sign-in button needs (the client id is public by design) */
router.get('/config', (_req, res) => {
  res.json({
    google_client_id: config.googleClientId || null,
    dev_login: process.env.DEV_LOGIN === 'on' && config.nodeEnv !== 'production',
  });
});

/** Google sign-in: the browser sends Google's ID token; we verify it with Google, then start a session */
router.post('/google', async (req, res) => {
  try {
    if (!config.googleClientId || !tokensEnabled()) {
      return res.status(503).json({ public: true, error: 'Sign-in is not set up yet. Please try again later.' });
    }
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    if (!credential || credential.length > 4096) return res.status(400).json({ error: 'Missing Google credential' });

    let payload;
    try {
      const ticket = await google.verifyIdToken({ idToken: credential, audience: config.googleClientId });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      return res.status(401).json({ error: 'Please use a Google account with a verified email.' });
    }

    const { rows } = await pool.query(
      `INSERT INTO customers (google_sub, email, name, picture, last_login_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, name = COALESCE(customers.name, EXCLUDED.name),
         picture = EXCLUDED.picture, last_login_at = NOW(), updated_at = NOW()
       RETURNING *`,
      [payload.sub, payload.email.toLowerCase(), cleanText(payload.name, 120), payload.picture || null]
    );
    const customer = rows[0];
    if (customer.is_blocked) {
      return res.status(403).json({ error: 'This account has been suspended. Please contact care@gftd.in.', code: 'ACCOUNT_BLOCKED' });
    }
    setCustomerCookie(res, signToken('customer', customer.id));
    res.json({ user: publicUser(customer) });
  } catch (error: any) {
    console.error('Google sign-in error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Local testing only (no Google needed): DEV_LOGIN=on and NODE_ENV not production.
 * Never available on the live server.
 */
if (process.env.DEV_LOGIN === 'on' && config.nodeEnv !== 'production') {
  console.warn('⚠️  DEV_LOGIN is on — test sign-in at POST /api/account/dev-login (local only)');
  router.post('/dev-login', async (req, res) => {
    const email = String(req.body?.email || 'tester@example.com').toLowerCase().slice(0, 120);
    const { rows } = await pool.query(
      `INSERT INTO customers (google_sub, email, name) VALUES ($1, $2, $3)
       ON CONFLICT (google_sub) DO UPDATE SET last_login_at = NOW() RETURNING *`,
      [`dev:${email}`, email, cleanText(req.body?.name, 120) || 'Test Customer']);
    if (rows[0].is_blocked) return res.status(403).json({ error: 'This account has been suspended.', code: 'ACCOUNT_BLOCKED' });
    setCustomerCookie(res, signToken('customer', rows[0].id));
    res.json({ user: publicUser(rows[0]) });
  });
}

/** Who is signed in (null when nobody — not an error, so the shop doesn't log 401s on every page) */
router.get('/me', async (req, res) => {
  try {
    const c = await currentCustomer(req);
    res.json({ user: c && !c.is_blocked ? publicUser(c) : null });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/logout', (_req, res) => {
  clearCustomerCookie(res);
  res.json({ success: true });
});

router.put('/me', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    const name = cleanText(req.body?.name, 120);
    const phone = req.body?.phone ? digits(req.body.phone) : null;
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number' });
    const { rows } = await pool.query(
      `UPDATE customers SET name = COALESCE($1, name), phone = COALESCE($2, phone), updated_at = NOW() WHERE id = $3 RETURNING *`,
      [name, phone, c.id]);
    res.json({ user: publicUser(rows[0]) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Addresses ─────────────────────────────────────────────────────────────────

const addressFields = (b: any) => {
  const f = {
    label: cleanText(b?.label, 40),
    name: cleanText(b?.name, 120),
    phone: digits(b?.phone),
    alt_phone: b?.alt_phone ? digits(b.alt_phone) : null,
    address: cleanText(b?.address, 500),
    city: cleanText(b?.city, 80),
    state: cleanText(b?.state, 80),
    pincode: digits(b?.pincode),
    is_default: b?.is_default === true,
  };
  const problem =
    !f.name ? 'Please enter the recipient’s name'
    : !/^[6-9]\d{9}$/.test(f.phone) ? 'Please enter a valid 10-digit mobile number'
    : f.alt_phone && !/^\d{10}$/.test(f.alt_phone) ? 'Alternate number must be 10 digits'
    : !f.address ? 'Please enter the address'
    : !f.city || !f.state ? 'Please enter the city and state'
    : !/^\d{6}$/.test(f.pincode) ? 'Please enter a valid 6-digit pincode'
    : null;
  return { f, problem };
};

router.get('/addresses', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    const { rows } = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = $1 ORDER BY is_default DESC, updated_at DESC', [c.id]);
    res.json(rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/addresses', requireCustomer, async (req, res) => {
  const client = await pool.connect();
  try {
    const c = (await currentCustomer(req))!;
    const { f, problem } = addressFields(req.body);
    if (problem) return res.status(400).json({ error: problem });
    await client.query('BEGIN');
    const count = await client.query('SELECT COUNT(*)::int AS n FROM customer_addresses WHERE customer_id = $1', [c.id]);
    if (count.rows[0].n >= 20) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'You can save up to 20 addresses' }); }
    const makeDefault = f.is_default || count.rows[0].n === 0;
    if (makeDefault) await client.query('UPDATE customer_addresses SET is_default = false WHERE customer_id = $1', [c.id]);
    const { rows } = await client.query(
      `INSERT INTO customer_addresses (customer_id, label, name, phone, alt_phone, address, city, state, pincode, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [c.id, f.label, f.name, f.phone, f.alt_phone, f.address, f.city, f.state, f.pincode, makeDefault]);
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (error: any) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

router.put('/addresses/:id', requireCustomer, async (req, res) => {
  const client = await pool.connect();
  try {
    const c = (await currentCustomer(req))!;
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid address' });
    const { f, problem } = addressFields(req.body);
    if (problem) return res.status(400).json({ error: problem });
    await client.query('BEGIN');
    if (f.is_default) await client.query('UPDATE customer_addresses SET is_default = false WHERE customer_id = $1', [c.id]);
    const { rows } = await client.query(
      `UPDATE customer_addresses SET label=$1, name=$2, phone=$3, alt_phone=$4, address=$5, city=$6, state=$7, pincode=$8,
         is_default = CASE WHEN $9 THEN true ELSE is_default END, updated_at = NOW()
       WHERE id = $10 AND customer_id = $11 RETURNING *`,
      [f.label, f.name, f.phone, f.alt_phone, f.address, f.city, f.state, f.pincode, f.is_default, req.params.id, c.id]);
    await client.query('COMMIT');
    if (!rows.length) return res.status(404).json({ error: 'Address not found' });
    res.json(rows[0]);
  } catch (error: any) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

router.delete('/addresses/:id', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid address' });
    const { rows } = await pool.query('DELETE FROM customer_addresses WHERE id = $1 AND customer_id = $2 RETURNING is_default', [req.params.id, c.id]);
    // Keep one default address when the default one is removed
    if (rows[0]?.is_default) {
      await pool.query(`UPDATE customer_addresses SET is_default = true WHERE id = (
        SELECT id FROM customer_addresses WHERE customer_id = $1 ORDER BY updated_at DESC LIMIT 1)`, [c.id]);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Wishlist ──────────────────────────────────────────────────────────────────

router.get('/wishlist', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    const { rows } = await pool.query(
      `SELECT w.kind, w.item_id AS id, w.created_at,
              COALESCE(p.name, cb.name) AS name, COALESCE(p.image_url, cb.image_url) AS image_url,
              COALESCE(p.price, cb.discount_price) AS price, p.original_price,
              COALESCE(p.is_active, cb.is_active, false) AS is_active
       FROM wishlist_items w
       LEFT JOIN products p ON w.kind = 'product' AND p.id = w.item_id
       LEFT JOIN combos cb ON w.kind = 'combo' AND cb.id = w.item_id
       WHERE w.customer_id = $1 ORDER BY w.created_at DESC`, [c.id]);
    res.json(rows.map((r: any) => ({ ...r, price: r.price != null ? Number(r.price) : null, original_price: r.original_price != null ? Number(r.original_price) : null })));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/wishlist', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    const kind = req.body?.kind === 'combo' ? 'combo' : req.body?.kind === 'product' ? 'product' : null;
    const id = req.body?.id;
    if (!kind || !isUuid(id)) return res.status(400).json({ error: 'Invalid item' });
    const exists = await pool.query(`SELECT 1 FROM ${kind === 'product' ? 'products' : 'combos'} WHERE id = $1`, [id]);
    if (!exists.rows.length) return res.status(404).json({ error: 'Item not found' });
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM wishlist_items WHERE customer_id = $1', [c.id]);
    if (count.rows[0].n >= 200) return res.status(400).json({ error: 'Your wishlist is full' });
    await pool.query('INSERT INTO wishlist_items (customer_id, kind, item_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [c.id, kind, id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/wishlist/:kind(product|combo)/:id', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid item' });
    await pool.query('DELETE FROM wishlist_items WHERE customer_id = $1 AND kind = $2 AND item_id = $3', [c.id, req.params.kind, req.params.id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Orders ────────────────────────────────────────────────────────────────────

/** The customer's orders: placed while signed in, plus older ones with the same (Google-verified) email */
router.get('/orders', requireCustomer, async (req, res) => {
  try {
    const c = (await currentCustomer(req))!;
    const { rows } = await pool.query(
      `SELECT id, custom_order_id, items, subtotal, shipping_charge, cod_charge, coupon_discount, total_amount,
              status, payment_status, payment_method, tracking_number, shipping_city, created_at
       FROM orders WHERE customer_id = $1 OR lower(customer_email) = lower($2)
       ORDER BY created_at DESC LIMIT 100`, [c.id, c.email]);
    res.json(rows.map((o: any) => ({ ...o, total_amount: Number(o.total_amount) || 0 })));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Admin: customers (spot and block fake-order accounts) ──────────────────────

router.get('/admin/customers', requireAuth, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 80) : '';
    const { rows } = await pool.query(
      `SELECT c.id, c.email, c.name, c.picture, c.phone, c.is_blocked, c.blocked_reason, c.created_at, c.last_login_at,
              COUNT(o.id)::int AS orders,
              COUNT(o.id) FILTER (WHERE o.status = 'cancelled')::int AS cancelled,
              COUNT(o.id) FILTER (WHERE o.payment_method = 'cod')::int AS cod_orders,
              COALESCE(SUM(o.total_amount) FILTER (WHERE o.status <> 'cancelled'), 0)::float AS spent
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
       WHERE $1 = '' OR lower(c.email) LIKE '%' || $1 || '%' OR lower(COALESCE(c.name, '')) LIKE '%' || $1 || '%' OR c.phone LIKE '%' || $1 || '%'
       GROUP BY c.id ORDER BY c.last_login_at DESC LIMIT 300`, [q]);
    res.json(rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/admin/customers/:id/block', requireAuth, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid customer' });
    const blocked = req.body?.blocked === true;
    const { rows } = await pool.query(
      `UPDATE customers SET is_blocked = $1, blocked_reason = $2, updated_at = NOW() WHERE id = $3 RETURNING id, is_blocked, blocked_reason`,
      [blocked, blocked ? cleanText(req.body?.reason, 200) : null, req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Customer not found' });
    res.json(rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

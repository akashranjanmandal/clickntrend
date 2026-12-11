import express from 'express';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';
import { getPaymentSettings } from '../utils/paymentSettings';
import { getShippingSettings, normaliseShipping } from '../utils/shippingSettings';
import { getThemeSettings, getCurrentTheme, normaliseThemeSettings } from '../utils/themeSettings';

const router = express.Router();

console.log('✅ settings routes loaded');

// Settings the shop pages may read. Anything else in site_settings (e.g. pending payments) stays private.
const PUBLIC_KEYS = new Set(['payment', 'stats']);

router.get('/', async (req, res) => {
  try {
    const { key } = req.query;
    if (!key) return res.status(400).json({ error: 'key is required' });

    if (key === 'payment') return res.json({ value: await getPaymentSettings() });
    if (key === 'shipping') return res.json({ value: await getShippingSettings() });
    if (key === 'theme') return res.json({ value: await getCurrentTheme() });
    if (typeof key !== 'string' || !PUBLIC_KEYS.has(key)) return res.status(404).json({ value: null });

    const result = await pool.query(
      'SELECT value FROM site_settings WHERE key = $1',
      [key]
    );

    res.json(result.rows[0] ?? { value: null });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: update payment settings (COD on/off and COD charge)
router.put('/admin/payment', requireAuth, async (req, res) => {
  try {
    const current = await getPaymentSettings();
    const { cod_enabled, cod_charge } = req.body;

    if (cod_enabled !== undefined && typeof cod_enabled !== 'boolean') {
      return res.status(400).json({ error: 'cod_enabled must be true or false' });
    }
    if (cod_charge !== undefined && (!Number.isFinite(Number(cod_charge)) || Number(cod_charge) < 0 || Number(cod_charge) > 10000)) {
      return res.status(400).json({ error: 'COD charge must be between ₹0 and ₹10,000' });
    }

    const value = {
      cod_enabled: cod_enabled ?? current.cod_enabled,
      cod_charge: cod_charge !== undefined ? Math.round(Number(cod_charge)) : current.cod_charge,
    };
    await pool.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('payment', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(value)]
    );
    res.json({ success: true, value });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: shipping rules (free-shipping minimum and flat charge)
router.put('/admin/shipping', requireAuth, async (req, res) => {
  try {
    const current = await getShippingSettings();
    for (const k of ['free_above', 'charge'] as const) {
      const v = req.body?.[k];
      if (v !== undefined && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100000)) {
        return res.status(400).json({ error: k === 'charge' ? 'Shipping charge must be between ₹0 and ₹1,00,000' : 'Free-shipping minimum must be between ₹0 and ₹1,00,000' });
      }
    }
    const value = normaliseShipping({ ...current, ...req.body });
    await pool.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('shipping', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(value)]
    );
    res.json({ success: true, value });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: festival theme — manual choice, date schedule and effect switches
router.get('/admin/theme', requireAuth, async (_req, res) => {
  try {
    res.json({ value: await getThemeSettings(), current: await getCurrentTheme() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/admin/theme', requireAuth, async (req, res) => {
  try {
    const value = normaliseThemeSettings(req.body);
    await pool.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('theme', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(value)]
    );
    res.json({ success: true, value, current: await getCurrentTheme() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

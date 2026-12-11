import { pool } from './db';

/** Shipping rules the admin edits (Admin → Payments & COD). Stored in site_settings under "shipping". */
export interface ShippingSettings {
  /** Orders with a subtotal at or above this ship free (₹) */
  free_above: number;
  /** Flat shipping charge below that (₹) */
  charge: number;
}

export const DEFAULT_SHIPPING: ShippingSettings = { free_above: 999, charge: 99 };

const money = (v: any, fallback: number) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.max(0, Math.round(Number(v))) : fallback);

export function normaliseShipping(v: any): ShippingSettings {
  return { free_above: money(v?.free_above, DEFAULT_SHIPPING.free_above), charge: money(v?.charge, DEFAULT_SHIPPING.charge) };
}

export async function getShippingSettings(): Promise<ShippingSettings> {
  const { rows } = await pool.query(`SELECT value FROM site_settings WHERE key = 'shipping'`);
  return normaliseShipping(rows[0]?.value || {});
}

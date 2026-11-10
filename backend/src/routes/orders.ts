import express, { Request, Response } from 'express';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';
import { getPaymentSettings } from '../utils/paymentSettings';
import { priceOrder, assertTotalsMatch, withServerPrices, PricingError } from '../utils/pricing';
import { ORDER_NUMBER_LOCK } from '../utils/orderNumber';
import { currentCustomer, requireOrderingCustomer } from '../middleware/customer';
import {
  sendOrderConfirmationEmail,
  sendAdminNotification,
  sendOrderStatusUpdateEmail,
} from '../services/gmailService';

const router = express.Router();

function transformOrder(o: any) {
  return {
    ...o,
    total_amount: parseFloat(o.total_amount) || 0,
    subtotal: o.subtotal != null ? parseFloat(o.subtotal) || 0 : o.subtotal,
    grand_total: o.grand_total != null ? parseFloat(o.grand_total) || 0 : o.grand_total,
    coupon_discount: o.coupon_discount != null ? parseFloat(o.coupon_discount) || 0 : o.coupon_discount,
    shipping_charge: o.shipping_charge != null ? parseFloat(o.shipping_charge) || 0 : o.shipping_charge,
    cod_charge: o.cod_charge != null ? parseFloat(o.cod_charge) || 0 : o.cod_charge,
  };
}

// Generate custom order ID
async function generateCustomOrderId(): Promise<string> {
  try {
    const result = await pool.query(
      `SELECT custom_order_id FROM orders ORDER BY created_at DESC LIMIT 1`
    );
    let nextNumber = 100;
    if (result.rows[0]?.custom_order_id) {
      const match = result.rows[0].custom_order_id.match(/GFTD#(\d+)/);
      if (match) nextNumber = parseInt(match[1]) + 1;
    }
    return `GFTD#${nextNumber}`;
  } catch (error) {
    console.error('Error generating custom order ID:', error);
    return `GFTD#${Date.now()}`;
  }
}

// Track order by custom order ID and phone (public)
router.get('/track', async (req: Request, res: Response) => {
  try {
    const { orderId, phone } = req.query;
    if (!orderId || !phone) {
      return res.status(400).json({ error: 'Order ID and phone number are required' });
    }

    const result = await pool.query(
      'SELECT * FROM orders WHERE custom_order_id = $1 AND customer_phone = $2',
      [orderId, phone]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error tracking order:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get orders (admin)
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM orders ORDER BY created_at DESC');
    res.json(result.rows.map(transformOrder));
  } catch (error: any) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get order by ID (admin)
// Order confirmation page (public). The order UUID is only known to the customer who
// just placed it, so it acts as the access key; non-UUID ids are rejected outright.
router.get('/confirmation/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const result = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(transformOrder(result.rows[0]));
  } catch (error: any) {
    console.error('Error fetching order confirmation:', error);
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(transformOrder(result.rows[0]));
  } catch (error: any) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: error.message });
  }
});

// (Removed: public GET /customer/:phone — it exposed every customer's orders to anyone with a phone number.
//  Customers use /track with order ID + phone; admins use /api/admin/orders.)

// Update order status (admin)
router.patch('/:id/status', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const previous = await pool.query('SELECT status FROM orders WHERE id = $1', [id]);
    const result = await pool.query(
      `UPDATE orders SET status = $1, updated_at = $2 WHERE id = $3 RETURNING *`,
      [status, new Date().toISOString(), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });

    const order = result.rows[0];

    // Send status update email async
    sendOrderStatusUpdateEmail({ ...order, old_status: previous.rows[0]?.status, new_status: status }).catch((err: any) =>
      console.error('Error sending status update email:', err)
    );

    res.json({ success: true, order });
  } catch (error: any) {
    console.error('Error updating order status:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create COD order (public)
router.post('/cod', requireOrderingCustomer, async (req: Request, res: Response) => {
  const customer = (await currentCustomer(req))!;
  try {
    // Checkout sends the order fields at the top level; also accept { order_data: {...} }
    const order_data = req.body?.order_data ?? req.body;

    if (!order_data?.name || !order_data?.email || !order_data?.phone) {
      return res.status(400).json({ error: 'Missing customer information' });
    }

    // COD is switched on/off from the admin Settings tab; the charge comes from there too
    const paymentSettings = await getPaymentSettings();
    if (!paymentSettings.cod_enabled) {
      return res.status(403).json({ error: 'Cash on Delivery is currently not available. Please pay online.' });
    }

    // Prices come from the database, never the browser; the cart must show the same total
    const priced = await priceOrder(order_data, 'cod');
    assertTotalsMatch(order_data, priced);
    const data = withServerPrices(order_data, priced);

    const client = await pool.connect();
    let order: any;
    try {
      await client.query('BEGIN');
      // One order number at a time, so two simultaneous orders can't get the same GFTD#
      await client.query('SELECT pg_advisory_xact_lock($1)', [ORDER_NUMBER_LOCK]);
      const custom_order_id = await generateCustomOrderId();
      const now = new Date().toISOString();

      const orderRecord = {
        custom_order_id,
        items: JSON.stringify(data.items),
        subtotal: data.subtotal,
        shipping_charge: data.shipping_charge,
        cod_charge: data.cod_charge,
        coupon_code: data.coupon_code,
        coupon_discount: data.coupon_discount,
        total_amount: data.total_amount,
        customer_name: (data.name || '').trim(),
        customer_email: (data.email || '').trim().toLowerCase(),
        customer_phone: (data.phone || '').replace(/\D/g, ''),
        customer_alt_phone: (data.alt_phone || '').replace(/\D/g, '') || null,
        special_requests: (data.special_requests || '').trim(),
        shipping_address: (data.address || '').trim(),
        shipping_city: (data.city || '').trim(),
        shipping_state: (data.state || '').trim(),
        shipping_pincode: (data.pincode || '').trim(),
        shipping_country: 'India',
        payment_method: 'cod',
        status: 'pending',
        created_at: now,
        updated_at: now,
        customer_id: customer.id,
      };

      const result = await client.query(
        `INSERT INTO orders
           (custom_order_id, items, subtotal, shipping_charge, cod_charge, coupon_code, coupon_discount,
            total_amount, customer_name, customer_email, customer_phone, customer_alt_phone, special_requests,
            shipping_address, shipping_city, shipping_state, shipping_pincode,
            shipping_country, payment_method, status, created_at, updated_at, customer_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         RETURNING *`,
        Object.values(orderRecord)
      );
      order = result.rows[0];

      // Track coupon usage (server-validated discount)
      if (data.coupon_code && data.coupon_discount > 0) {
        const couponResult = await client.query('SELECT id FROM coupons WHERE code = $1', [data.coupon_code]);
        if (couponResult.rows.length > 0) {
          const coupon = couponResult.rows[0];
          await client.query(
            `INSERT INTO coupon_usage (coupon_id, order_id, customer_email, discount_amount, used_at) VALUES ($1,$2,$3,$4,$5)`,
            [coupon.id, order.id, orderRecord.customer_email, data.coupon_discount, now]
          );
          await client.query(`UPDATE coupons SET used_count = used_count + 1, updated_at = $1 WHERE id = $2`, [now, coupon.id]);
        }
      }
      // Remember the phone on the account (pre-fills the next checkout)
      if (orderRecord.customer_phone) await client.query('UPDATE customers SET phone = $1, updated_at = NOW() WHERE id = $2', [orderRecord.customer_phone, customer.id]);
      await client.query('COMMIT');
    } catch (txError) {
      await client.query('ROLLBACK').catch(() => {});
      throw txError;
    } finally {
      client.release();
    }

    // Send emails async
    Promise.allSettled([
      sendOrderConfirmationEmail(order),
      sendAdminNotification(order),
    ]);

    res.json({
      success: true,
      order: {
        id: order.id,
        custom_order_id: order.custom_order_id,
        tracking_id: order.custom_order_id,
      },
    });
  } catch (error: any) {
    if (error instanceof PricingError) return res.status(error.status).json({ success: false, error: error.message, ...error.extra });
    console.error('Error creating COD order:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get order statistics (admin)
router.get('/admin/stats', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*) AS total_orders,
         SUM(total_amount) AS total_revenue,
         COUNT(*) FILTER (WHERE payment_status = 'paid') AS paid_orders,
         COUNT(*) FILTER (WHERE status = 'pending') AS pending_orders,
         COUNT(*) FILTER (WHERE status = 'shipped') AS shipped_orders,
         COUNT(*) FILTER (WHERE status = 'delivered') AS delivered_orders,
         COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_orders
       FROM orders`
    );
    res.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error fetching order stats:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

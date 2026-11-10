import express, { Request, Response } from 'express';
import { pool } from '../utils/db';
import { requireAuth } from '../middleware/auth';
import { r2 } from '../utils/r2';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { sendOrderStatusUpdateEmail } from '../services/gmailService';
import { buildUpdate, CATEGORY_FIELDS, PRODUCT_FIELDS } from '../utils/sqlUpdate';
import { imageUpload, readUpload, cleanupUploads, UploadError } from '../utils/uploads';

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

// 20 MB image, real content checked, temp file removed afterwards (utils/uploads)
const upload = imageUpload(1);

// ========== IMAGE UPLOAD ==========

router.post('/upload-image', requireAuth, cleanupUploads, upload.single('image'), async (req: Request, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const { body, contentType, ext } = await readUpload(req.file);
    const fileName = `product-${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;

    await r2.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: `products/${fileName}`,
        Body: body,
        ContentType: contentType,
      })
    );

    const publicUrl = `${process.env.R2_PUBLIC_URL}/products/${fileName}`;
    res.json({ success: true, image_url: publicUrl, file_name: fileName, message: 'Image uploaded successfully' });
  } catch (error: any) {
    if (error instanceof UploadError) return res.status(error.status).json({ error: error.message });
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

// ========== PRODUCTS ==========

router.get('/products', requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 25, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const search = (req.query.search as string || '').trim();
    const gender = (req.query.gender as string || '').trim();
    const category = (req.query.category as string || '').trim();
    const status = (req.query.status as string || '').trim();
    const customizable = (req.query.customizable as string || '').trim();

    // Filter params are $1..$n (shared by the COUNT query); LIMIT/OFFSET come after
    const conditions: string[] = [];
    const filterParams: any[] = [];
    const add = (sql: (n: string) => string, value: any) => { filterParams.push(value); conditions.push(sql(`$${filterParams.length}`)); };
    if (search) add(n => `(p.name ILIKE ${n} OR p.sku ILIKE ${n})`, `%${search}%`);
    if (gender && gender !== 'all') add(n => `p.gender = ${n}`, gender);
    if (category && category !== 'all') add(n => `EXISTS (SELECT 1 FROM product_categories pc2 JOIN categories c2 ON c2.id = pc2.category_id
                                                         WHERE pc2.product_id = p.id AND c2.name = ${n})`, category);
    if (status === 'active') conditions.push('p.is_active = true');
    if (status === 'inactive') conditions.push('p.is_active = false');
    const stock = (req.query.stock as string || '').trim();
    if (stock === 'out') conditions.push('p.stock_quantity <= 0');
    if (stock === 'low') conditions.push('p.stock_quantity > 0 AND p.stock_quantity <= 5');
    if (stock === 'in') conditions.push('p.stock_quantity > 5');
    const tag = (req.query.tag as string || '').trim().toLowerCase();
    if (/^[a-z0-9-]{2,40}$/.test(tag)) add(n => `${n} = ANY(p.highlights)`, tag);
    const productSort: Record<string, string> = { created: 'p.created_at', name: 'p.name', price: 'p.price', stock: 'p.stock_quantity' };
    const productOrder = `${productSort[String(req.query.sort || '')] || 'p.created_at'} ${req.query.dir === 'asc' ? 'ASC' : 'DESC'}`;
    if (customizable === 'yes') conditions.push('p.is_customizable = true');
    if (customizable === 'no') conditions.push('COALESCE(p.is_customizable, false) = false');
    const searchClause = conditions.map(c => `AND ${c}`).join(' ');
    const params = [...filterParams, limit, offset];
    const limitIdx = filterParams.length + 1;

    const [dataResult, countResult] = await Promise.all([
      pool.query(
        `SELECT p.id, p.name, p.price, p.original_price, p.discount_percentage,
                p.image_url, p.stock_quantity, p.sku, p.is_customizable,
                p.is_active, p.has_colors, p.has_sizes, p.gender, p.category,
                p.social_proof_enabled, p.highlights, p.created_at, p.updated_at,
                COALESCE(
                  jsonb_agg(DISTINCT jsonb_build_object('category', to_jsonb(cat.*)))
                  FILTER (WHERE cat.id IS NOT NULL), '[]'::jsonb
                ) AS product_categories
         FROM products p
         LEFT JOIN product_categories pcat ON pcat.product_id = p.id
         LEFT JOIN categories cat ON cat.id = pcat.category_id
         WHERE 1=1 ${searchClause}
         GROUP BY p.id
         ORDER BY ${productOrder}
         LIMIT $${limitIdx} OFFSET $${limitIdx + 1}`,
        params
      ),
      pool.query(
        `SELECT COUNT(*) FROM products p WHERE 1=1 ${searchClause}`,
        filterParams
      ),
    ]);

    const transformedData = dataResult.rows.map((product: any) => ({
      ...product,
      price: parseFloat(product.price) || 0,
      categories: (product.product_categories || []).map((pc: any) => pc.category),
      colors: [],
      sizes: [],
    }));

    res.json({ data: transformedData, total: parseInt(countResult.rows[0].count) });
  } catch (error: any) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: error.message });
  }
});

// Full product for the edit form (the list above only returns summary columns)
router.get('/products/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const [productResult, categoriesResult, colorsResult, sizesResult] = await Promise.all([
      pool.query('SELECT * FROM products WHERE id = $1', [id]),
      pool.query(
        `SELECT c.* FROM product_categories pc
         JOIN categories c ON c.id = pc.category_id
         WHERE pc.product_id = $1`,
        [id]
      ),
      pool.query('SELECT * FROM product_colors WHERE product_id = $1 ORDER BY display_order ASC', [id]),
      pool.query('SELECT * FROM product_sizes WHERE product_id = $1 ORDER BY display_order ASC', [id]),
    ]);

    if (productResult.rows.length === 0) return res.status(404).json({ error: 'Product not found' });

    const p = productResult.rows[0];
    const num = (v: any) => (v != null ? parseFloat(v) : v);
    res.json({
      ...p,
      price: num(p.price),
      original_price: num(p.original_price),
      discount_percentage: num(p.discount_percentage),
      customization_price: num(p.customization_price),
      additional_images: p.additional_images || [],
      categories: categoriesResult.rows,
      colors: colorsResult.rows.map((c: any) => ({ ...c, price_modifier: num(c.price_modifier) })),
      sizes: sizesResult.rows.map((s: any) => ({ ...s, price_modifier: num(s.price_modifier) })),
    });
  } catch (error: any) {
    console.error('Error fetching product:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/products', requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      name, description, price, original_price,
      discount_percentage, image_url, stock_quantity,
      gender, sku, is_customizable, customization_price,
      max_customization_characters, max_customization_images,
      max_customization_lines, additional_images,
      social_proof_enabled, social_proof_text,
      social_proof_initial_count, social_proof_end_count,
      is_active, has_colors, has_sizes,
    } = req.body;

    console.log('Creating product:', { name, price, has_colors, has_sizes });

    const now = new Date().toISOString();
    const result = await pool.query(
      `INSERT INTO products
         (name, description, price, original_price, discount_percentage, image_url,
          stock_quantity, gender, sku, is_customizable, customization_price,
          max_customization_characters, max_customization_images, max_customization_lines,
          additional_images, social_proof_enabled, social_proof_text,
          social_proof_initial_count, social_proof_end_count,
          is_active, has_colors, has_sizes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       RETURNING *`,
      [
        name, description,
        parseFloat(price),
        original_price ? parseFloat(original_price) : null,
        discount_percentage ? parseInt(discount_percentage) : null,
        image_url,
        parseInt(stock_quantity) || 0,
        gender || 'unisex',
        sku,
        is_customizable || false,
        customization_price ? parseFloat(customization_price) : 0,
        max_customization_characters ? parseInt(max_customization_characters) : 50,
        max_customization_images ? parseInt(max_customization_images) : 10,
        max_customization_lines ? parseInt(max_customization_lines) : 0,
        additional_images || [],
        social_proof_enabled !== false,
        social_proof_text || '🔺{count} People are Purchasing Right Now',
        social_proof_initial_count ? parseInt(social_proof_initial_count) : 5,
        social_proof_end_count ? parseInt(social_proof_end_count) : 15,
        is_active !== undefined ? is_active : true,
        has_colors || false,
        has_sizes || false,
        now, now,
      ]
    );

    const product = result.rows[0];
    console.log('Product created:', product.id);
    res.json({ success: true, product });
  } catch (error: any) {
    console.error('Create product error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.put('/products/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const body = { ...req.body };
    if (body.max_customization_lines) body.max_customization_lines = parseInt(body.max_customization_lines);

    // Only real product columns are written; anything else in the body is ignored
    const update = buildUpdate(body, PRODUCT_FIELDS, { extra: ['updated_at = NOW()'] });
    if (!update) return res.status(400).json({ error: 'No product fields to update' });

    const result = await pool.query(
      `UPDATE products SET ${update.setClause} WHERE id = $${update.values.length + 1} RETURNING *`,
      [...update.values, id]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json({ success: true, product: result.rows[0] });
  } catch (error: any) {
    console.error('Update product error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.delete('/products/:id', requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    // Run both dependency checks in parallel
    const [orderCheck, comboCheck] = await Promise.all([
      client.query('SELECT id FROM order_items WHERE product_id = $1 LIMIT 1', [id]),
      client.query('SELECT COUNT(*) FROM combo_products WHERE product_id = $1', [id]),
    ]);

    if (orderCheck.rows.length > 0) {
      client.release();
      return res.status(400).json({
        error: 'Cannot delete product that has existing orders. Consider deactivating it instead.',
      });
    }
    if (parseInt(comboCheck.rows[0].count) > 0) {
      client.release();
      return res.status(400).json({
        error: 'Cannot delete product that is part of a combo. Remove it from combos first.',
      });
    }

    // Delete all child records in parallel inside a transaction, then remove the product
    await client.query('BEGIN');
    await Promise.all([
      client.query('DELETE FROM reviews WHERE product_id = $1', [id]),
      client.query('DELETE FROM social_proof_stats WHERE product_id = $1', [id]),
      client.query('DELETE FROM product_categories WHERE product_id = $1', [id]),
      client.query('DELETE FROM product_colors WHERE product_id = $1', [id]),
      client.query('DELETE FROM product_sizes WHERE product_id = $1', [id]),
    ]);
    await client.query('DELETE FROM products WHERE id = $1', [id]);
    await client.query('COMMIT');

    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (error: any) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Delete product error:', error);
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// ========== PRODUCT COLORS ==========

router.get('/products/:id/colors', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM product_colors WHERE product_id = $1 ORDER BY display_order ASC',
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/products/:id/colors', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { color_name, color_code, image_url, additional_images, stock_quantity, price_modifier, is_active, display_order } = req.body;
    const now = new Date().toISOString();

    const result = await pool.query(
      `INSERT INTO product_colors
         (product_id, color_name, color_code, image_url, additional_images,
          stock_quantity, price_modifier, is_active, display_order, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [id, color_name, color_code, image_url, additional_images || [],
       stock_quantity || 10, price_modifier || 0,
       is_active !== undefined ? is_active : true, display_order || 0, now, now]
    );
    res.json({ success: true, color: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/products/:id/colors', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM product_colors WHERE product_id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== PRODUCT SIZES ==========

router.get('/products/:id/sizes', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM product_sizes WHERE product_id = $1 ORDER BY display_order ASC',
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/products/:id/sizes', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { size_name, size_code, stock_quantity, price_modifier, is_active, display_order } = req.body;
    const now = new Date().toISOString();

    const result = await pool.query(
      `INSERT INTO product_sizes
         (product_id, size_name, size_code, stock_quantity, price_modifier,
          is_active, display_order, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id, size_name, size_code, stock_quantity || 10, price_modifier || 0,
       is_active !== undefined ? is_active : true, display_order || 0, now, now]
    );
    res.json({ success: true, size: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/products/:id/sizes', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM product_sizes WHERE product_id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== PRODUCT CATEGORIES ==========

router.delete('/products/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM product_categories WHERE product_id = $1', [req.params.id]);
    res.json({ success: true, message: 'All categories removed from product' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/products/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { categories } = req.body;

    if (!categories || !Array.isArray(categories) || categories.length === 0) {
      return res.status(400).json({ error: 'No categories provided' });
    }

    const results = [];
    for (const c of categories) {
      const result = await pool.query(
        `INSERT INTO product_categories (product_id, category_id)
         VALUES ($1,$2) ON CONFLICT DO NOTHING
         RETURNING *, (SELECT to_jsonb(cat.*) FROM categories cat WHERE cat.id = $2) AS category`,
        [id, c.category_id]
      );
      if (result.rows.length > 0) results.push(result.rows[0]);
    }
    res.json({ success: true, categories: results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/products/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT cat.* FROM product_categories pc
       JOIN categories cat ON cat.id = pc.category_id
       WHERE pc.product_id = $1`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== CATEGORIES ==========

router.get('/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    let result;
    try {
      result = await pool.query(
        `SELECT id, name, description, icon, icon_type, image_url, color, hover_effect,
                display_order, is_active, created_at, updated_at
         FROM categories ORDER BY display_order ASC`
      );
    } catch (e) {
      result = await pool.query(
        `SELECT id, name, description, icon, icon_type, color, hover_effect,
                display_order, is_active, created_at, updated_at
         FROM categories ORDER BY display_order ASC`
      );
      return res.json(result.rows.map((c: any) => ({ ...c, image_url: null })));
    }
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    const { name, description, icon, icon_type, image_url, color, hover_effect, display_order, is_active } = req.body;
    const resolvedImageUrl = icon_type === 'image' ? (image_url || icon) : (image_url || null);
    const finalIcon = icon_type === 'image' ? 'image' : (icon || 'Gift');
    const now = new Date().toISOString();

    const result = await pool.query(
      `INSERT INTO categories
         (name, description, icon, icon_type, image_url, color, hover_effect,
          display_order, is_active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [name, description, finalIcon, icon_type || 'lucide', resolvedImageUrl,
       color || 'from-pink-100 to-pink-50', hover_effect || 'scale',
       display_order || 0, is_active !== undefined ? is_active : true, now, now]
    );
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/categories/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const updates = { ...req.body };
    if (updates.icon_type === 'image') {
      updates.image_url = updates.image_url || updates.icon;
      updates.icon = 'image';
    }
    // Only real category columns are written; unknown keys are ignored
    const update = buildUpdate(updates, CATEGORY_FIELDS, { extra: ['updated_at = NOW()'] });
    if (!update) return res.status(400).json({ error: 'Nothing to update' });

    const result = await pool.query(
      `UPDATE categories SET ${update.setClause} WHERE id = $${update.values.length + 1} RETURNING *`,
      [...update.values, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/categories/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== ORDERS ==========

router.get('/orders', requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 25, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const search = (req.query.search as string || '').trim();
    const status = (req.query.status as string || '').trim();
    
    // Filter params are numbered $1..$n so the same WHERE clause works for the
    // COUNT query; LIMIT/OFFSET are appended after them for the data query.
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    if (search) {
      conditions.push(`(customer_name ILIKE $${paramIdx} OR customer_email ILIKE $${paramIdx} OR customer_phone ILIKE $${paramIdx} OR custom_order_id ILIKE $${paramIdx})`);
      params.push(`%${search}%`);
      paramIdx++;
    }
    if (status && status !== 'all') {
      conditions.push(`status = $${paramIdx}`);
      params.push(status);
      paramIdx++;
    }
    const paymentStatus = (req.query.payment_status as string || '').trim();
    if (paymentStatus && paymentStatus !== 'all') {
      conditions.push(`payment_status = $${paramIdx}`);
      params.push(paymentStatus);
      paramIdx++;
    }
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;
    const dateFrom = String(req.query.date_from || ''), dateTo = String(req.query.date_to || '');
    if (isoDate.test(dateFrom)) {
      conditions.push(`(created_at AT TIME ZONE 'Asia/Kolkata')::date >= $${paramIdx}::date`);
      params.push(dateFrom); paramIdx++;
    }
    if (isoDate.test(dateTo)) {
      conditions.push(`(created_at AT TIME ZONE 'Asia/Kolkata')::date <= $${paramIdx}::date`);
      params.push(dateTo); paramIdx++;
    }
    const payMethod = (req.query.payment_method as string || '').trim();
    if (payMethod === 'cod' || payMethod === 'online') {
      conditions.push(`payment_method = $${paramIdx}`);
      params.push(payMethod); paramIdx++;
    }
    const sortColumn: Record<string, string> = { created: 'created_at', amount: 'total_amount', status: 'status', customer: 'customer_name', payment: 'payment_status' };
    const orderBy = `${sortColumn[String(req.query.sort || '')] || 'created_at'} ${req.query.dir === 'asc' ? 'ASC' : 'DESC'}, created_at DESC`;
    const customization = (req.query.customization as string || '').trim();
    if (customization === 'yes' || customization === 'no') {
      const hasCustomization = `EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(items) = 'array' THEN items ELSE '[]'::jsonb END) it
                                        WHERE it ? 'customization' AND jsonb_typeof(it->'customization') <> 'null')`;
      conditions.push(customization === 'yes' ? hasCustomization : `NOT ${hasCustomization}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    // The list never carries photos that older orders embedded as raw base64 (some are several MB);
    // opening an order loads it in full (GET /orders/:id).
    const [dataResult, countResult] = await Promise.all([
      pool.query(
        `SELECT id, custom_order_id, razorpay_order_id, razorpay_payment_id, subtotal, shipping_charge, cod_charge, coupon_code,
                coupon_discount, total_amount, grand_total, customer_name, customer_email, customer_phone, customer_alt_phone,
                special_requests, shipping_address, shipping_city, shipping_state, shipping_pincode, shipping_country,
                payment_method, status, payment_status, paid_at, refund_data, refunded_at, tracking_number, customer_id,
                created_at, updated_at,
                (pg_column_size(items) > 100000) AS items_trimmed,
                CASE WHEN pg_column_size(items) > 100000
                     THEN regexp_replace(items::text, 'data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=]+', '', 'g')::jsonb
                     ELSE items END AS items
         FROM orders ${whereClause} ORDER BY ${orderBy} LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
        [...params, limit, offset]
      ),
      pool.query(`SELECT COUNT(*) FROM orders ${whereClause}`, params),
    ]);

    res.json({ data: dataResult.rows.map(transformOrder), total: parseInt(countResult.rows[0].count) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/orders/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) return res.status(404).json({ error: 'Order not found' });
    const result = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(transformOrder(result.rows[0]));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

const ORDER_STATUSES = ['pending', 'processing', 'paid', 'shipped', 'delivered', 'completed', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];

// Update order status / payment status / tracking number. Only these fields are
// accepted (column names are never taken from the request body).
router.put('/orders/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, payment_status, tracking_number } = req.body;

    if (status !== undefined && !ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid status: ${status}` });
    }
    if (payment_status !== undefined && !PAYMENT_STATUSES.includes(payment_status)) {
      return res.status(400).json({ error: `Invalid payment status: ${payment_status}` });
    }

    const current = await pool.query('SELECT status FROM orders WHERE id = $1', [id]);
    if (current.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const oldStatus = current.rows[0].status;

    const sets: string[] = [];
    const values: any[] = [];
    const set = (column: string, value: any) => { values.push(value); sets.push(`${column} = $${values.length}`); };

    if (status !== undefined) set('status', status);
    if (tracking_number !== undefined) set('tracking_number', String(tracking_number).trim() || null);
    if (payment_status !== undefined) {
      set('payment_status', payment_status);
      if (payment_status === 'paid') sets.push('paid_at = COALESCE(paid_at, NOW())');
      if (payment_status === 'refunded') sets.push('refunded_at = COALESCE(refunded_at, NOW())');
    }
    if (sets.length === 0) return res.status(400).json({ error: 'Nothing to update' });
    sets.push('updated_at = NOW()');

    values.push(id);
    const result = await pool.query(
      `UPDATE orders SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    const order = result.rows[0];

    // Email the customer when the order status actually changed
    let emailSent: boolean | null = null;
    if (status !== undefined && status !== oldStatus) {
      const emailResult = await sendOrderStatusUpdateEmail({
        ...order,
        old_status: oldStatus,
        new_status: status,
      });
      emailSent = emailResult.success;
    }

    res.json({ success: true, order, emailSent });
  } catch (error: any) {
    console.error('Error updating order:', error);
    res.status(500).json({ error: error.message });
  }
});

// ========== COMBOS ==========

router.get('/combos', requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 25, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const [dataResult, countResult] = await Promise.all([
      pool.query(
        `SELECT c.id, c.name, c.description, c.discount_percentage, c.discount_price,
                c.image_url, c.is_active, c.created_at, c.updated_at,
                COALESCE(
                  jsonb_agg(DISTINCT jsonb_build_object('quantity', cp.quantity,
                    'product', jsonb_build_object('id', p.id, 'name', p.name, 'price', p.price,
                      'image_url', p.image_url, 'is_customizable', p.is_customizable,
                      'has_colors', p.has_colors, 'has_sizes', p.has_sizes)))
                  FILTER (WHERE cp.product_id IS NOT NULL), '[]'::jsonb
                ) AS combo_products
         FROM combos c
         LEFT JOIN combo_products cp ON cp.combo_id = c.id
         LEFT JOIN products p ON p.id = cp.product_id
         GROUP BY c.id
         ORDER BY c.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query(`SELECT COUNT(*) FROM combos`),
    ]);

    const data = dataResult.rows.map((combo: any) => ({
      ...combo,
      categories: [],
    }));
    res.json({ data, total: parseInt(countResult.rows[0].count) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/combos', requireAuth, async (req: Request, res: Response) => {
  try {
    const { name, description, discount_percentage, discount_price, image_url, is_active } = req.body;
    const now = new Date().toISOString();

    const result = await pool.query(
      `INSERT INTO combos
         (name, description, discount_percentage, discount_price, image_url, is_active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [name, description,
       discount_percentage ? parseInt(discount_percentage) : null,
       discount_price ? parseFloat(discount_price) : null,
       image_url, is_active !== undefined ? is_active : true, now, now]
    );
    res.json({ success: true, combo: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/combos/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, discount_percentage, discount_price, image_url, is_active } = req.body;

    const result = await pool.query(
      `UPDATE combos
       SET name=$1, description=$2, discount_percentage=$3, discount_price=$4,
           image_url=$5, is_active=$6, updated_at=$7
       WHERE id=$8 RETURNING *`,
      [name, description,
       discount_percentage ? parseInt(discount_percentage) : null,
       discount_price ? parseFloat(discount_price) : null,
       image_url, is_active, new Date().toISOString(), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Combo not found' });
    res.json({ success: true, combo: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/combos/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM combo_products WHERE combo_id = $1', [id]);
    await pool.query('DELETE FROM combo_categories WHERE combo_id = $1', [id]);
    await pool.query('DELETE FROM combos WHERE id = $1', [id]);
    res.json({ success: true, message: 'Combo deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== COMBO PRODUCTS ==========

router.get('/combos/:comboId/products', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT cp.product_id, cp.quantity, to_jsonb(p.*) AS product
       FROM combo_products cp
       JOIN products p ON p.id = cp.product_id
       WHERE cp.combo_id = $1`,
      [req.params.comboId]
    );
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/combos/:comboId/products', requireAuth, async (req: Request, res: Response) => {
  try {
    const { comboId } = req.params;
    const { products } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ error: 'No products provided' });
    }

    const results = [];
    for (const p of products) {
      const r = await pool.query(
        'INSERT INTO combo_products (combo_id, product_id, quantity) VALUES ($1,$2,$3) RETURNING *',
        [comboId, p.product_id, p.quantity || 1]
      );
      results.push(r.rows[0]);
    }
    res.json({ success: true, data: results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/combos/:comboId/products', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM combo_products WHERE combo_id = $1', [req.params.comboId]);
    res.json({ success: true, message: 'All products removed from combo' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== COMBO CATEGORIES ==========

router.delete('/combos/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM combo_categories WHERE combo_id = $1', [req.params.id]);
    res.json({ success: true, message: 'All categories removed from combo' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/combos/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { categories } = req.body;

    if (!categories || !Array.isArray(categories) || categories.length === 0) {
      return res.status(400).json({ error: 'No categories provided' });
    }

    const results = [];
    for (const c of categories) {
      const r = await pool.query(
        `INSERT INTO combo_categories (combo_id, category_id) VALUES ($1,$2)
         RETURNING *, (SELECT to_jsonb(cat.*) FROM categories cat WHERE cat.id = $2) AS category`,
        [id, c.category_id]
      );
      results.push(r.rows[0]);
    }
    res.json({ success: true, categories: results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/combos/:id/categories', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT cat.* FROM combo_categories cc
       JOIN categories cat ON cat.id = cc.category_id
       WHERE cc.combo_id = $1`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ========== EXTRA COMBO ENDPOINTS ==========

router.put('/combos/:id/products/:productId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id, productId } = req.params;
    const { quantity } = req.body;
    if (!quantity || quantity < 1) return res.status(400).json({ error: 'Valid quantity is required' });

    const result = await pool.query(
      `UPDATE combo_products SET quantity=$1
       WHERE combo_id=$2 AND product_id=$3 RETURNING *`,
      [quantity, id, productId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found in combo' });
    res.json({ success: true, product: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/combos/:id/products/:productId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id, productId } = req.params;
    await pool.query(
      'DELETE FROM combo_products WHERE combo_id=$1 AND product_id=$2',
      [id, productId]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/available-products', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT p.*,
              COALESCE(
                jsonb_agg(DISTINCT jsonb_build_object('category', to_jsonb(cat.*)))
                FILTER (WHERE cat.id IS NOT NULL), '[]'::jsonb
              ) AS product_categories
       FROM products p
       LEFT JOIN product_categories pcat ON pcat.product_id = p.id
       LEFT JOIN categories cat ON cat.id = pcat.category_id
       WHERE p.is_active = true
       GROUP BY p.id ORDER BY p.name`
    );
    const data = result.rows.map((p: any) => ({
      ...p,
      categories: (p.product_categories || []).map((pc: any) => pc.category),
    }));
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/combos/:id/duplicate', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const originalResult = await pool.query('SELECT * FROM combos WHERE id = $1', [id]);
    if (originalResult.rows.length === 0) return res.status(404).json({ error: 'Combo not found' });
    const original = originalResult.rows[0];

    const now = new Date().toISOString();
    const newComboResult = await pool.query(
      `INSERT INTO combos
         (name, description, discount_percentage, discount_price, image_url, is_active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [`${original.name} (Copy)`, original.description,
       original.discount_percentage, original.discount_price,
       original.image_url, false, now, now]
    );
    const newCombo = newComboResult.rows[0];

    const products = await pool.query('SELECT product_id, quantity FROM combo_products WHERE combo_id=$1', [id]);
    for (const p of products.rows) {
      await pool.query(
        'INSERT INTO combo_products (combo_id, product_id, quantity) VALUES ($1,$2,$3)',
        [newCombo.id, p.product_id, p.quantity]
      );
    }

    const cats = await pool.query('SELECT category_id FROM combo_categories WHERE combo_id=$1', [id]);
    for (const c of cats.rows) {
      await pool.query(
        'INSERT INTO combo_categories (combo_id, category_id) VALUES ($1,$2)',
        [newCombo.id, c.category_id]
      );
    }

    res.json({ success: true, combo: newCombo });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Health check
router.get('/test', (_req: Request, res: Response) => {
  res.json({ message: 'Admin API is working!' });
});

export default router;

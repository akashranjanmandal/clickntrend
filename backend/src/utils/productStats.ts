import { pool } from './db';

/**
 * Rating and real "bought this week" numbers for a list of products, in two queries
 * (so product cards don't each have to ask the server for them).
 */
export async function withStats<T extends { id: string }>(rows: T[]): Promise<(T & { rating: number | null; review_count: number; week_buyers: number })[]> {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const [ratings, buyers] = await Promise.all([
    pool.query(
      `SELECT product_id, ROUND(AVG(rating)::numeric, 1)::float AS rating, COUNT(*)::int AS count
       FROM reviews WHERE is_approved = true AND product_id = ANY($1::uuid[]) GROUP BY product_id`, [ids]),
    pool.query(
      `SELECT COALESCE(item->>'product_id', item->>'id') AS ref, COUNT(DISTINCT o.id)::int AS orders
       FROM orders o, jsonb_array_elements(o.items) AS item
       WHERE o.created_at > NOW() - INTERVAL '7 days' AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
       GROUP BY 1`),
  ]);
  const ratingBy = new Map(ratings.rows.map((r: any) => [r.product_id, r]));
  const buyersBy = new Map(buyers.rows.map((r: any) => [String(r.ref), r.orders]));
  return rows.map(r => ({
    ...r,
    rating: ratingBy.get(r.id)?.rating ?? null,
    review_count: ratingBy.get(r.id)?.count ?? 0,
    week_buyers: buyersBy.get(r.id) ?? 0,
  }));
}

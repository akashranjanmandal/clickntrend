import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/tokens';
import { pool } from '../utils/db';

export interface AdminUser { id: string; email: string; role: 'super' | 'admin' }

/** The admin making this request (set by requireAuth) */
export const currentAdmin = (req: Request): AdminUser => (req as any)._admin;

// A signed-in admin is re-checked against the database, but not on every single request:
// the result is remembered for 30 seconds (and forgotten at once when an admin is changed).
const cache = new Map<string, { admin: AdminUser | null; at: number }>();
const CACHE_MS = 30_000;
export const forgetAdmin = (id?: string) => { if (id) cache.delete(id); else cache.clear(); };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Admin-only routes: a valid, unexpired admin token (from /api/admin-auth/verify)
 * belonging to an admin account that is still active.
 */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
    const id = verifyToken('admin', token);
    const deny = () => res.status(401).json({ error: 'Your admin session has expired. Please sign in again.', code: 'ADMIN_AUTH' });
    if (!id || !UUID_RE.test(id)) return deny();
    let hit = cache.get(id);
    if (!hit || Date.now() - hit.at > CACHE_MS) {
      const { rows } = await pool.query('SELECT id, email, role FROM admins WHERE id = $1 AND is_active', [id]);
      hit = { admin: rows[0] || null, at: Date.now() };
      cache.set(id, hit);
    }
    if (!hit.admin) return deny();
    (req as any)._admin = hit.admin;
    next();
  } catch (err) {
    next(err);
  }
};

/** Super admin only (after requireAuth) */
export const requireSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (currentAdmin(req)?.role !== 'super') return res.status(403).json({ error: 'Only the super admin can do this.' });
  next();
};

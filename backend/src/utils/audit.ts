import type { Request, Response, NextFunction } from 'express';
import { pool } from './db';
import { currentAdmin } from '../middleware/auth';

/** Records one admin action. Never throws (logging must not break the request). */
export function logAudit(req: Request, action: string, opts: { target?: string; admin?: { id: string; email: string } | null } = {}) {
  const admin = opts.admin ?? (req as any)._admin ?? null;
  pool.query(
    'INSERT INTO admin_audit_log (admin_id, admin_email, action, target, ip) VALUES ($1, $2, $3, $4, $5)',
    [admin?.id ?? null, admin?.email ?? null, action.slice(0, 120), opts.target?.slice(0, 200) ?? null, req.ip ?? null]
  ).catch(err => console.error('audit log failed:', err.message));
}

/**
 * Logs every successful change (POST / PUT / PATCH / DELETE) made by a signed-in admin,
 * e.g. "PUT /api/admin/orders/:id". Only the route and ids are kept — never the request body.
 */
export function auditAdminWrites(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => {
    if (res.statusCode >= 400 || !currentAdmin(req)) return;
    const route = (req.route?.path as string | undefined) || '';
    logAudit(req, `${req.method} ${req.baseUrl}${route === '/' ? '' : route}`, { target: req.originalUrl.split('?')[0] });
  });
  next();
}

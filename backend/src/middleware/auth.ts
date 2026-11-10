import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/tokens';

/** Admin-only routes: needs a valid, unexpired admin token (from POST /api/admin-auth/login) */
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!verifyToken('admin', token)) {
    return res.status(401).json({ error: 'Your admin session has expired. Please sign in again.', code: 'ADMIN_AUTH' });
  }
  next();
};

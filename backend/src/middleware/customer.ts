import type { Request, Response, NextFunction } from 'express';
import { pool } from '../utils/db';
import { CUSTOMER_COOKIE, readCookie, verifyToken } from '../utils/tokens';

export interface Customer {
  id: string; email: string; name: string | null; picture: string | null; phone: string | null; is_blocked: boolean;
}

/** The signed-in customer for this request (from the session cookie), or null */
export async function currentCustomer(req: Request): Promise<Customer | null> {
  if ((req as any)._customer !== undefined) return (req as any)._customer;
  const id = verifyToken('customer', readCookie(req, CUSTOMER_COOKIE));
  let customer: Customer | null = null;
  if (id) {
    const { rows } = await pool.query('SELECT id, email, name, picture, phone, is_blocked FROM customers WHERE id = $1', [id]);
    customer = rows[0] || null;
  }
  (req as any)._customer = customer;
  return customer;
}

/** Routes for signed-in customers only */
export async function requireCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const customer = await currentCustomer(req);
    if (!customer) return res.status(401).json({ error: 'Please sign in to continue.', code: 'LOGIN_REQUIRED' });
    next();
  } catch (err) {
    next(err);
  }
}

/** Placing an order: signed in and not blocked */
export async function requireOrderingCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const customer = await currentCustomer(req);
    if (!customer) return res.status(401).json({ success: false, error: 'Please sign in with Google to place your order.', code: 'LOGIN_REQUIRED' });
    if (customer.is_blocked) {
      return res.status(403).json({ success: false, error: 'This account cannot place orders. Please contact us at care@gftd.in.', code: 'ACCOUNT_BLOCKED' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

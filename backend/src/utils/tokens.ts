import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import config from '../config';

/**
 * Signed login tokens (JWT, HS256) for the admin panel and for customers.
 * The "typ" claim keeps them apart: a customer token never opens the admin panel.
 */
let secret = config.jwtSecret;
if (!secret) {
  if (config.nodeEnv === 'production') {
    console.error('❌ JWT_SECRET is not set — admin and customer logins are disabled until it is added to .env');
  } else {
    // Local development only: a random secret per start (everyone is logged out on restart)
    secret = crypto.randomBytes(32).toString('hex');
    console.warn('⚠️  JWT_SECRET not set — using a temporary secret for local development');
  }
}
export const tokensEnabled = () => !!secret;

type TokenType = 'admin' | 'customer';
const LIFETIME: Record<TokenType, string> = { admin: '12h', customer: '30d' };

export function signToken(typ: TokenType, sub: string): string {
  if (!secret) throw new Error('Login is not configured (JWT_SECRET missing)');
  return jwt.sign({ typ }, secret, { subject: sub, expiresIn: LIFETIME[typ] as any, algorithm: 'HS256', issuer: 'gftd' });
}

/** Returns the subject (user id) if the token is valid and of the right type, else null */
export function verifyToken(typ: TokenType, token: string | undefined | null): string | null {
  if (!secret || !token) return null;
  try {
    const p = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'gftd' }) as jwt.JwtPayload;
    return p.typ === typ && typeof p.sub === 'string' ? p.sub : null;
  } catch {
    return null;
  }
}

// ── Customer session cookie (httpOnly: page scripts can never read it) ────────
export const CUSTOMER_COOKIE = 'gftd_session';
const THIRTY_DAYS = 30 * 24 * 3600 * 1000;

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function setCustomerCookie(res: Response, token: string) {
  res.cookie(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.clientUrl.startsWith('https://'),
    maxAge: THIRTY_DAYS,
    path: '/',
  });
}

export function clearCustomerCookie(res: Response) {
  res.clearCookie(CUSTOMER_COOKIE, { path: '/', sameSite: 'lax', secure: config.clientUrl.startsWith('https://') });
}

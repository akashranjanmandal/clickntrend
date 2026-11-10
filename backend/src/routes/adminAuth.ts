import express from 'express';
import bcrypt from 'bcryptjs';
import config from '../config';
import { signToken, tokensEnabled } from '../utils/tokens';
import { requireAuth } from '../middleware/auth';

/**
 * Admin sign-in. The password lives only in the server .env:
 *   ADMIN_PASSWORD_HASH=<bcrypt hash>   (preferred — make one with: npm run hash-password)
 *   or ADMIN_PASSWORD=<plain password>
 * Local development without either keeps the old password "admin123".
 */
const router = express.Router();

const passwordHash: string | null = (() => {
  if (config.adminPasswordHash) return config.adminPasswordHash;
  if (config.adminPassword) return bcrypt.hashSync(config.adminPassword, 10);
  if (config.nodeEnv !== 'production') {
    console.warn('⚠️  ADMIN_PASSWORD not set — local admin password is "admin123"');
    return bcrypt.hashSync('admin123', 10);
  }
  console.error('❌ ADMIN_PASSWORD_HASH / ADMIN_PASSWORD not set — admin sign-in is disabled until one is added to .env');
  return null;
})();

// Slow down password guessing: every failure waits, and many failures lock sign-in for a while
const failures: number[] = [];
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 20;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

router.post('/login', async (req, res) => {
  const now = Date.now();
  while (failures.length && failures[0] < now - WINDOW_MS) failures.shift();
  if (failures.length >= MAX_FAILURES) {
    return res.status(429).json({ error: 'Too many wrong passwords. Please wait 15 minutes and try again.' });
  }
  if (!passwordHash || !tokensEnabled()) {
    return res.status(503).json({ public: true, error: 'Admin sign-in is not configured on the server.' });
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const ok = password.length > 0 && password.length <= 200 && await bcrypt.compare(password, passwordHash);
  if (!ok) {
    failures.push(now);
    await sleep(800);
    return res.status(401).json({ error: 'Incorrect password' });
  }
  res.json({ token: signToken('admin', 'admin'), expires_in: 12 * 3600 });
});

/** Lets the admin panel check a stored token on load */
router.get('/me', requireAuth, (_req, res) => res.json({ ok: true }));

export default router;

import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import config from '../config';
import { pool } from '../utils/db';
import { signToken, tokensEnabled } from '../utils/tokens';
import { requireAuth, requireSuperAdmin, currentAdmin, forgetAdmin } from '../middleware/auth';
import { logAudit } from '../utils/audit';
import { isUuid, isEmail } from '../utils/validate';
import { adminMailTransport, adminMailSender } from '../utils/adminMail';

/**
 * Admin sign-in in two steps:
 *   1. email + password  →  a 6-digit code is emailed to that admin
 *   2. the code          →  a signed admin token (12 hours)
 * Admin accounts live in the `admins` table (migration 009). The super admin can reset anyone's password.
 */
const router = express.Router();

const CODE_TTL_MIN = 10;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_AFTER_SEC = 60;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const hashCode = (code: string) => crypto.createHash('sha256').update(code).digest('hex');
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
const publicAdmin = (a: any) => ({ id: a.id, email: a.email, role: a.role });

// Slow down guessing: many failures (any email) lock password sign-in for a while
const failures: number[] = [];
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 20;
const locked = () => {
  const now = Date.now();
  while (failures.length && failures[0] < now - WINDOW_MS) failures.shift();
  return failures.length >= MAX_FAILURES;
};

/** Emails the code. Local development without working email prints it to the server log instead. */
async function sendCode(email: string, code: string) {
  const devPrint = config.nodeEnv !== 'production' && process.env.DEV_LOGIN === 'on';
  if (devPrint) { console.log(`🔑 [DEV] Admin sign-in code for ${email}: ${code}`); return; }
  await adminMailTransport().sendMail({
    from: adminMailSender(),
    to: email,
    subject: `${code} is your GFTD admin sign-in code`,
    text: `Your GFTD admin sign-in code is ${code}. It expires in ${CODE_TTL_MIN} minutes. If you didn't try to sign in, change your password.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px">
      <p style="color:#555">Your GFTD admin sign-in code:</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:16px 0">${code}</p>
      <p style="color:#777;font-size:13px">It expires in ${CODE_TTL_MIN} minutes. If you didn't try to sign in, change your password straight away.</p>
    </div>`,
  });
}

const maskEmail = (e: string) => e.replace(/^(.{2})[^@]*(@.*)$/, (_m, a, b) => `${a}•••${b}`);

/** Step 1: email + password → code sent */
router.post('/login', async (req, res) => {
  try {
    if (locked()) return res.status(429).json({ error: 'Too many wrong attempts. Please wait 15 minutes and try again.' });
    if (!tokensEnabled()) return res.status(503).json({ public: true, error: 'Admin sign-in is not configured on the server (JWT_SECRET missing).' });

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const { rows } = isEmail(email) ? await pool.query('SELECT * FROM admins WHERE lower(email) = $1 AND is_active', [email]) : { rows: [] as any[] };
    const admin = rows[0];
    const ok = !!admin && password.length > 0 && password.length <= 200 && await bcrypt.compare(password, admin.password_hash);
    if (!ok) {
      logAudit(req, 'LOGIN_FAILED', { target: email.slice(0, 120), admin: null });
      failures.push(Date.now());
      await sleep(800);
      return res.status(401).json({ error: 'Incorrect email or password' });
    }

    const code = newCode();
    const { rows: [challenge] } = await pool.query(
      `INSERT INTO admin_login_codes (admin_id, code_hash, expires_at) VALUES ($1, $2, NOW() + make_interval(mins => $3)) RETURNING id`,
      [admin.id, hashCode(code), CODE_TTL_MIN]);
    try {
      await sendCode(admin.email, code);
    } catch (err: any) {
      console.error('❌ Could not email admin sign-in code:', err?.message);
      return res.status(502).json({ public: true, error: 'We could not send the sign-in code by email. Please try again in a minute.' });
    }
    res.json({ challenge_id: challenge.id, sent_to: maskEmail(admin.email), expires_in: CODE_TTL_MIN * 60 });
  } catch (error: any) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: error.message });
  }
});

/** Step 2: the emailed code → admin token */
router.post('/verify', async (req, res) => {
  try {
    const { challenge_id } = req.body || {};
    const code = String(req.body?.code || '').replace(/\D/g, '');
    if (!isUuid(challenge_id) || code.length !== 6) return res.status(400).json({ error: 'Enter the 6-digit code from the email' });

    const { rows } = await pool.query(
      `SELECT c.*, a.email, a.role, a.is_active FROM admin_login_codes c JOIN admins a ON a.id = c.admin_id WHERE c.id = $1`, [challenge_id]);
    const c = rows[0];
    if (!c || c.used_at || !c.is_active) return res.status(400).json({ error: 'This code is no longer valid. Please sign in again.', code: 'RESTART' });
    if (new Date(c.expires_at) < new Date()) return res.status(400).json({ error: 'The code has expired. Please sign in again.', code: 'RESTART' });
    if (c.attempts >= MAX_CODE_ATTEMPTS) return res.status(400).json({ error: 'Too many wrong codes. Please sign in again.', code: 'RESTART' });

    const match = crypto.timingSafeEqual(Buffer.from(hashCode(code)), Buffer.from(c.code_hash));
    if (!match) {
      await pool.query('UPDATE admin_login_codes SET attempts = attempts + 1 WHERE id = $1', [c.id]);
      const left = MAX_CODE_ATTEMPTS - c.attempts - 1;
      return res.status(401).json({ error: left > 0 ? `Wrong code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Please sign in again.', ...(left <= 0 && { code: 'RESTART' }) });
    }

    await pool.query('UPDATE admin_login_codes SET used_at = NOW() WHERE id = $1', [c.id]);
    await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = $1', [c.admin_id]);
    logAudit(req, 'LOGIN', { admin: { id: c.admin_id, email: c.email } });
    // Old codes are no longer needed
    pool.query(`DELETE FROM admin_login_codes WHERE created_at < NOW() - INTERVAL '1 day'`).catch(() => {});
    res.json({ token: signToken('admin', c.admin_id), expires_in: 12 * 3600, admin: { id: c.admin_id, email: c.email, role: c.role } });
  } catch (error: any) {
    console.error('Admin verify error:', error);
    res.status(500).json({ error: error.message });
  }
});

/** Send a fresh code for the same sign-in (once a minute) */
router.post('/resend', async (req, res) => {
  try {
    const { challenge_id } = req.body || {};
    if (!isUuid(challenge_id)) return res.status(400).json({ error: 'Please sign in again.', code: 'RESTART' });
    const { rows } = await pool.query(
      `SELECT c.*, a.email, a.is_active FROM admin_login_codes c JOIN admins a ON a.id = c.admin_id WHERE c.id = $1`, [challenge_id]);
    const c = rows[0];
    if (!c || c.used_at || !c.is_active) return res.status(400).json({ error: 'Please sign in again.', code: 'RESTART' });
    const age = (Date.now() - new Date(c.created_at).getTime()) / 1000;
    if (age < RESEND_AFTER_SEC) return res.status(429).json({ error: `Please wait ${Math.ceil(RESEND_AFTER_SEC - age)} seconds before asking for a new code.` });

    const code = newCode();
    await pool.query(
      `UPDATE admin_login_codes SET code_hash = $1, attempts = 0, created_at = NOW(), expires_at = NOW() + make_interval(mins => $2) WHERE id = $3`,
      [hashCode(code), CODE_TTL_MIN, c.id]);
    await sendCode(c.email, code);
    res.json({ success: true, sent_to: maskEmail(c.email) });
  } catch (error: any) {
    console.error('Admin resend error:', error);
    res.status(502).json({ public: true, error: 'We could not send the code. Please try again in a minute.' });
  }
});

/** Who is signed in (the admin panel checks its stored token with this) */
router.get('/me', requireAuth, (req, res) => res.json({ admin: publicAdmin(currentAdmin(req)) }));

const passwordProblem = (p: any) =>
  typeof p !== 'string' || p.length < 8 ? 'The password must be at least 8 characters'
  : p.length > 200 ? 'The password is too long'
  : null;

/** Any admin: change their own password */
router.put('/me/password', requireAuth, async (req, res) => {
  try {
    const me = currentAdmin(req);
    const { current_password, new_password } = req.body || {};
    const problem = passwordProblem(new_password);
    if (problem) return res.status(400).json({ error: problem });
    const { rows } = await pool.query('SELECT password_hash FROM admins WHERE id = $1', [me.id]);
    if (!rows[0] || typeof current_password !== 'string' || !(await bcrypt.compare(current_password, rows[0].password_hash))) {
      await sleep(500);
      return res.status(400).json({ error: 'Your current password is not correct' });
    }
    await pool.query('UPDATE admins SET password_hash = $1, password_changed_at = NOW(), updated_at = NOW() WHERE id = $2',
      [await bcrypt.hash(new_password, 12), me.id]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Super admin: every admin account */
router.get('/admins', requireAuth, requireSuperAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, email, role, is_active, last_login_at, password_changed_at, created_at FROM admins ORDER BY role DESC, email`);
    res.json(rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Super admin: set a new password for any admin (they then sign in with it) */
router.put('/admins/:id/password', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid admin' });
    const problem = passwordProblem(req.body?.new_password);
    if (problem) return res.status(400).json({ error: problem });
    const { rows } = await pool.query(
      `UPDATE admins SET password_hash = $1, password_changed_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING email`,
      [await bcrypt.hash(req.body.new_password, 12), req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Admin not found' });
    // Any sign-in that was half-way through for this admin is cancelled
    await pool.query('UPDATE admin_login_codes SET used_at = NOW() WHERE admin_id = $1 AND used_at IS NULL', [req.params.id]);
    res.json({ success: true, email: rows[0].email });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Super admin: add a new admin (they sign in with this password + an emailed code) */
router.post('/admins', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address' });
    const problem = passwordProblem(req.body?.password);
    if (problem) return res.status(400).json({ error: problem });
    const { rows } = await pool.query(
      `INSERT INTO admins (email, password_hash, role, password_changed_at) VALUES ($1, $2, 'admin', NOW()) RETURNING id, email, role, is_active`,
      [email, await bcrypt.hash(req.body.password, 12)]);
    res.json(rows[0]);
  } catch (error: any) {
    if (error.code === '23505') return res.status(409).json({ error: 'An admin with this email already exists' });
    res.status(500).json({ error: error.message });
  }
});

/** Super admin: switch an admin on or off (the super admin cannot be switched off) */
router.put('/admins/:id/active', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid admin' });
    const active = req.body?.active === true;
    const { rows } = await pool.query(
      `UPDATE admins SET is_active = $1, updated_at = NOW() WHERE id = $2 AND role <> 'super' RETURNING id, email, is_active`, [active, req.params.id]);
    if (!rows.length) return res.status(400).json({ error: 'This admin cannot be changed' });
    forgetAdmin(req.params.id); // takes effect straight away
    if (!active) await pool.query('UPDATE admin_login_codes SET used_at = NOW() WHERE admin_id = $1 AND used_at IS NULL', [req.params.id]);
    res.json(rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/** Super admin: activity log (sign-ins and every change admins make) */
router.get('/audit', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const offset = Math.max(parseInt(req.query.offset as string) || 0, 0);
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const like = `%${q}%`;
    const where = q ? 'WHERE admin_email ILIKE $1 OR action ILIKE $1 OR target ILIKE $1' : '';
    const [rows, count] = await Promise.all([
      pool.query(`SELECT id, admin_email, action, target, ip, created_at FROM admin_audit_log ${where} ORDER BY created_at DESC LIMIT ${q ? '$2' : '$1'} OFFSET ${q ? '$3' : '$2'}`, q ? [like, limit, offset] : [limit, offset]),
      pool.query(`SELECT COUNT(*)::int AS n FROM admin_audit_log ${where}`, q ? [like] : []),
    ]);
    res.json({ data: rows.rows, total: count.rows[0].n });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

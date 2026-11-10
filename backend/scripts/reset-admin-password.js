/**
 * Emergency admin password reset, run on the server (for when email sign-in codes can't be received):
 *   npm run admin:reset -- <admin-email> '<new-password>'
 * Uses the same database settings as the backend (backend/.env).
 */
require('dotenv/config');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const [email, password] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage: npm run admin:reset -- <admin-email> '<new-password>'");
  process.exit(1);
}
if (password.length < 8) {
  console.error('The password must be at least 8 characters.');
  process.exit(1);
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL !== 'false' ? { rejectUnauthorized: false } : false,
});

(async () => {
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `UPDATE admins SET password_hash = $1, is_active = true, password_changed_at = NOW(), updated_at = NOW()
     WHERE lower(email) = lower($2) RETURNING email, role`, [hash, email.trim()]);
  if (!rows.length) {
    console.error(`No admin with the email ${email}.`);
    process.exitCode = 1;
  } else {
    console.log(`Password reset for ${rows[0].email} (${rows[0].role}). They can sign in now.`);
  }
  await pool.end();
})().catch(err => { console.error(err.message); process.exit(1); });

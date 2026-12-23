const crypto = require('crypto');

const sessions = new Map();

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function createSession(ttlHours = 24) {
  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + Math.max(1, Number(ttlHours)) * 3600 * 1000;
  sessions.set(token, expiresAt);
  return { token, expiresAt };
}

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  const exp = token && sessions.get(token);
  if (!exp || exp < Date.now()) {
    return res.status(401).json({ error: 'Admin session expired or invalid.' });
  }
  next();
}

module.exports = { hashPassword, verifyPassword, createSession, requireAdmin };

import crypto from 'node:crypto';

export const SESSION_COOKIE = 'casa_session';
const SESSION_DAYS = 90;

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifySecret(secret, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(secret), parts[1], 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignorar */ }
    }
  }
  return out;
}

function isSecureRequest(req) {
  if (process.env.COOKIE_SECURE === '1') return true;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function setSessionCookie(res, req, token) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`,
  );
}

export function clearSessionCookie(res, req) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

export function createSession(db, userId, userAgent) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now.toISOString());
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)',
  ).run(sha256(token), userId, now.toISOString(), expires.toISOString(), String(userAgent || '').slice(0, 200));
  return { token, expiresAt: expires.toISOString() };
}

export function publicUser(u) {
  return { id: u.id, name: u.name, role: u.role, color: u.color, avatar: u.avatar, earns: !!u.earns };
}

export function authMiddleware(db) {
  return (req, res, next) => {
    req.user = null;
    req.sessionHash = null;
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (!token) return next();
    const hash = sha256(token);
    const row = db
      .prepare(
        `SELECT s.expires_at, u.id, u.name, u.role, u.color, u.avatar, u.earns, u.active
         FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
      )
      .get(hash);
    if (!row || !row.active) return next();
    if (row.expires_at <= new Date().toISOString()) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
      return next();
    }
    req.user = { id: row.id, name: row.name, role: row.role, color: row.color, avatar: row.avatar, earns: !!row.earns };
    req.sessionHash = hash;
    // Renueva la sesión de forma deslizante cuando le queda menos de 60 días.
    if (new Date(row.expires_at).getTime() - Date.now() < 60 * 86400000) {
      const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
      db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(expires, hash);
      setSessionCookie(res, req, token);
    }
    next();
  };
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'No tienes permiso para hacer esto' });
  next();
}

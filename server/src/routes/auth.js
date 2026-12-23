import express from 'express';
import {
  ApiError, badRequest, conflict, forbidden, requireAvatar, requireColor, requireString,
} from '../http.js';
import { getSetting, isSetupDone, setSetting, tx } from '../db.js';
import {
  clearSessionCookie, createSession, hashSecret, publicUser, requireAuth, setSessionCookie, verifySecret,
} from '../auth.js';
import { logAudit } from '../audit.js';
import { nowIso } from '../util.js';

const COLORS = ['#0A84FF', '#FF375F', '#FF9F0A', '#34C759', '#BF5AF2', '#5AC8FA'];

function validPassword(value, name) {
  const p = requireString(value, name, { min: 8, max: 100 });
  return p;
}

export function validPin(value, name = 'PIN') {
  if (typeof value !== 'string' && typeof value !== 'number') throw badRequest(`${name} no es válido`);
  const pin = String(value).trim();
  if (!/^\d{4}$/.test(pin)) throw badRequest(`${name} debe tener 4 números`);
  return pin;
}

export function authRoutes(db) {
  const router = express.Router();
  const attempts = new Map();

  const clientKey = (req, userId) => `${req.socket.remoteAddress || 'local'}:${userId}`;
  function tooManyAttempts(key) {
    const now = Date.now();
    const recent = (attempts.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
    attempts.set(key, recent);
    return recent.length >= 8;
  }
  function registerFailure(key) {
    const list = attempts.get(key) || [];
    list.push(Date.now());
    attempts.set(key, list);
  }

  router.get('/status', (req, res) => {
    res.json({
      setupDone: isSetupDone(db),
      familyName: getSetting(db, 'family_name', 'Nuestra casa'),
      // Si ya hay sesión iniciada, se devuelve aquí para evitar una petición extra al abrir la app.
      user: req.user ? publicUser(req.user) : null,
    });
  });

  // Lista pública (solo nombres y avatares) para la pantalla de acceso.
  router.get('/accounts', (req, res) => {
    if (!isSetupDone(db)) return res.json([]);
    const rows = db
      .prepare('SELECT id, name, role, color, avatar FROM users WHERE active = 1 ORDER BY CASE role WHEN \'child\' THEN 0 ELSE 1 END, id')
      .all();
    res.json(rows);
  });

  // Primer arranque: crea la familia, los dos administradores y las tareas iniciales.
  router.post('/setup', (req, res) => {
    if (isSetupDone(db)) throw conflict('La app ya está configurada');
    const body = req.body || {};
    const familyName = requireString(body.familyName, 'El nombre de la familia', { min: 1, max: 40 });
    if (!Array.isArray(body.admins) || body.admins.length !== 2) {
      throw badRequest('Hacen falta dos administradores (por ejemplo, papá y mamá)');
    }
    const admins = body.admins.map((a, i) => ({
      name: requireString(a && a.name, `El nombre del administrador ${i + 1}`, { min: 1, max: 24 }),
      password: validPassword(a && a.password, `La contraseña del administrador ${i + 1}`),
      color: requireColor(a && a.color, 'color', COLORS[i]),
      avatar: requireAvatar(a && a.avatar, i === 0 ? '👩' : '👨'),
    }));
    if (admins[0].name.toLowerCase() === admins[1].name.toLowerCase()) {
      throw badRequest('Los dos administradores deben tener nombres distintos');
    }

    const created = tx(db, () => {
      const now = nowIso();
      const insertUser = db.prepare(
        `INSERT INTO users (name, role, color, avatar, password_hash, active, created_at)
         VALUES (?, 'admin', ?, ?, ?, 1, ?)`,
      );
      const ids = admins.map((a) => Number(insertUser.run(a.name, a.color, a.avatar, hashSecret(a.password), now).lastInsertRowid));
      const insertTask = db.prepare(
        'INSERT INTO tasks (name, icon, rate_cents, active, sort_order, created_at) VALUES (?, ?, ?, 1, ?, ?)',
      );
      // Tarifas iniciales: lavadora 4 €, lavavajillas 3 €, limpieza del suelo 4 €.
      insertTask.run('Lavadora', '🧺', 400, 1, now);
      insertTask.run('Lavavajillas', '🍽️', 300, 2, now);
      insertTask.run('Limpieza del suelo', '🧹', 400, 3, now);
      setSetting(db, 'family_name', familyName);
      setSetting(db, 'timezone', process.env.APP_TZ || 'Europe/Madrid');
      setSetting(db, 'reminder_time', '20:00');
      setSetting(db, 'reminders_enabled', '1');
      setSetting(db, 'backups_enabled', '1');
      setSetting(db, 'setup_done', '1');
      logAudit(db, ids[0], 'family.create', 'family', null, `Creó la familia «${familyName}» con ${admins[0].name} y ${admins[1].name}`);
      return ids;
    });

    const session = createSession(db, created[0], req.headers['user-agent']);
    setSessionCookie(res, req, session.token);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(created[0]);
    res.status(201).json({ user: publicUser(user), familyName });
  });

  router.post('/login', (req, res) => {
    if (!isSetupDone(db)) throw conflict('La app todavía no está configurada');
    const body = req.body || {};
    const userId = Number(body.userId);
    const secret = typeof body.secret === 'string' ? body.secret : '';
    if (!Number.isInteger(userId) || userId < 1 || !secret) throw badRequest('Faltan datos para entrar');
    const key = clientKey(req, userId);
    if (tooManyAttempts(key)) throw new ApiError(429, 'Demasiados intentos. Espera unos minutos y vuelve a probar.');

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const ok = !!user && !!user.active && verifySecret(secret, user.role === 'admin' ? user.password_hash : user.pin_hash);
    if (!ok) {
      registerFailure(key);
      throw new ApiError(401, user && user.role === 'child' ? 'PIN incorrecto' : 'Contraseña incorrecta');
    }
    attempts.delete(key);
    const session = createSession(db, user.id, req.headers['user-agent']);
    setSessionCookie(res, req, session.token);
    res.json({ user: publicUser(user) });
  });

  router.post('/logout', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionHash);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user, familyName: getSetting(db, 'family_name', 'Nuestra casa') });
  });

  // Cambiar la contraseña propia (solo administradores; el PIN de los hijos lo cambia un administrador).
  router.post('/password', requireAuth, (req, res) => {
    if (req.user.role !== 'admin') throw forbidden('Los hijos usan PIN y lo cambia un administrador');
    const body = req.body || {};
    const current = requireString(body.current, 'La contraseña actual', { min: 1, max: 100 });
    const next = validPassword(body.next, 'La contraseña nueva');
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!row || !verifySecret(current, row.password_hash)) throw badRequest('La contraseña actual no es correcta');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashSecret(next), req.user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(req.user.id, req.sessionHash);
    logAudit(db, req.user.id, 'user.password', 'user', req.user.id, `${req.user.name} cambió su contraseña`);
    res.json({ ok: true });
  });

  // Cambiar el personaje o el color del propio perfil (todos los usuarios).
  router.patch('/profile', requireAuth, (req, res) => {
    const body = req.body || {};
    const sets = [];
    const values = [];
    const changes = [];
    if (body.avatar !== undefined) {
      const avatar = requireAvatar(body.avatar, req.user.avatar || '');
      if (avatar !== req.user.avatar) { sets.push('avatar = ?'); values.push(avatar); changes.push('personaje'); }
    }
    if (body.color !== undefined) {
      const color = requireColor(body.color, 'color', req.user.color);
      if (color !== String(req.user.color || '').toUpperCase()) { sets.push('color = ?'); values.push(color); changes.push('color'); }
    }
    if (sets.length) {
      values.push(req.user.id);
      db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...values);
      logAudit(db, req.user.id, 'user.profile', 'user', req.user.id, `${req.user.name} cambió su perfil: ${changes.join(', ')}`);
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(row) });
  });

  // Cambiar el PIN propio (solo hijos; los administradores usan contraseña).
  router.post('/pin', requireAuth, (req, res) => {
    if (req.user.role !== 'child') throw forbidden('Los administradores usan contraseña, no PIN');
    const key = `pin:${clientKey(req, req.user.id)}`;
    if (tooManyAttempts(key)) throw new ApiError(429, 'Demasiados intentos. Espera unos minutos y vuelve a probar.');
    const body = req.body || {};
    const current = typeof body.current === 'string' || typeof body.current === 'number' ? String(body.current).trim() : '';
    const next = validPin(body.next, 'El PIN nuevo');
    if (!/^\d{4}$/.test(current)) throw badRequest('Escribe tu PIN actual de 4 números');
    const row = db.prepare('SELECT pin_hash FROM users WHERE id = ?').get(req.user.id);
    if (!row || !verifySecret(current, row.pin_hash)) {
      registerFailure(key);
      throw badRequest('El PIN actual no es correcto');
    }
    if (next === current) throw badRequest('El PIN nuevo debe ser distinto del actual');
    attempts.delete(key);
    db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hashSecret(next), req.user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(req.user.id, req.sessionHash);
    logAudit(db, req.user.id, 'user.pin', 'user', req.user.id, `${req.user.name} cambió su PIN`);
    res.json({ ok: true });
  });

  return router;
}

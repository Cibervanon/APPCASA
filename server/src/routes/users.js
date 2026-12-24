import express from 'express';
import {
  badRequest, conflict, forbidden, notFound, requireAvatar, requireBool, requireColor, requireEnum, requireInt, requireString,
} from '../http.js';
import { hashSecret, requireAdmin } from '../auth.js';
import { logAudit } from '../audit.js';
import { nowIso } from '../util.js';
import { validPin } from './auth.js';

const COLORS = ['#0A84FF', '#FF375F', '#FF9F0A', '#34C759', '#BF5AF2', '#5AC8FA', '#FF6482', '#64D2FF'];

export function userRoutes(db) {
  const router = express.Router();
  router.use(requireAdmin);

  const getUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

  function assertFreeName(name, exceptId = null) {
    const row = db
      .prepare('SELECT id FROM users WHERE lower(name) = lower(?) AND active = 1 AND id <> ?')
      .get(name, exceptId ?? 0);
    if (row) throw conflict('Ya hay otra persona con ese nombre');
  }

  function otherActiveAdmins(userId) {
    return db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?").get(userId).n;
  }

  router.get('/', (req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.role, u.color, u.avatar, u.active, u.earns, u.created_at AS createdAt,
                CASE WHEN u.pin_hash IS NOT NULL THEN 1 ELSE 0 END AS hasPin,
                (SELECT COUNT(*) FROM entries e WHERE e.user_id = u.id) AS entryCount
         FROM users u ORDER BY CASE u.role WHEN 'admin' THEN 0 ELSE 1 END, u.id`,
      )
      .all();
    res.json(rows.map((u) => ({ ...u, active: !!u.active, hasPin: !!u.hasPin, earns: !!u.earns })));
  });

  router.post('/', (req, res) => {
    const body = req.body || {};
    const name = requireString(body.name, 'El nombre', { min: 1, max: 24 });
    const role = requireEnum(body.role, 'El rol', ['child', 'admin']);
    // Los hijos siempre ganan propinas; en administradores es opcional («También gana propinas»).
    const earns = role === 'admin' && body.earns !== undefined ? requireBool(body.earns, 'ganar propinas') : false;
    const color = requireColor(body.color, 'color', COLORS[db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'child'").get().n % COLORS.length]);
    const avatar = requireAvatar(body.avatar, role === 'child' ? '🙂' : '👤');
    assertFreeName(name);

    let pinHash = null;
    let passwordHash = null;
    if (role === 'child') {
      pinHash = hashSecret(validPin(body.pin));
    } else {
      passwordHash = hashSecret(requireString(body.password, 'La contraseña', { min: 8, max: 100 }));
    }
    const createdAt = nowIso();
    const info = db
      .prepare(
        'INSERT INTO users (name, role, color, avatar, pin_hash, password_hash, active, created_at, earns) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run(name, role, color, avatar, pinHash, passwordHash, createdAt, earns ? 1 : 0);
    const user = getUser(Number(info.lastInsertRowid));
    logAudit(db, req.user.id, 'user.create', 'user', user.id, `${req.user.name} creó la cuenta de ${name} (${role === 'child' ? 'hijo/a' : 'administrador/a'})`);
    res.status(201).json({ id: user.id, name: user.name, role: user.role, color: user.color, avatar: user.avatar, active: 1, earns: !!user.earns });
  });

  router.patch('/:id', (req, res) => {
    const id = Number(req.params.id);
    const user = getUser(id);
    if (!user) throw notFound('Esa cuenta no existe');
    const body = req.body || {};
    const changes = [];
    const sets = [];
    const values = [];

    let name = user.name;
    if (body.name !== undefined) {
      name = requireString(body.name, 'El nombre', { min: 1, max: 24 });
      assertFreeName(name, id);
      if (name !== user.name) { sets.push('name = ?'); values.push(name); changes.push('nombre'); }
    }
    if (body.color !== undefined) {
      const color = requireColor(body.color, 'color');
      if (color !== user.color) { sets.push('color = ?'); values.push(color); changes.push('color'); }
    }
    if (body.avatar !== undefined) {
      const avatar = requireAvatar(body.avatar, user.avatar);
      if (avatar !== user.avatar) { sets.push('avatar = ?'); values.push(avatar); changes.push('avatar'); }
    }
    if (body.active !== undefined) {
      const active = requireBool(body.active, 'activo');
      if (!active) {
        if (id === req.user.id) throw badRequest('No puedes desactivar tu propia cuenta');
        if (user.role === 'admin' && otherActiveAdmins(id) < 1) throw badRequest('Debe quedar al menos un administrador activo');
      }
      if ((active ? 1 : 0) !== user.active) { sets.push('active = ?'); values.push(active ? 1 : 0); changes.push(active ? 'cuenta activada' : 'cuenta desactivada'); }
    }
    if (body.earns !== undefined) {
      const earns = requireBool(body.earns, 'ganar propinas');
      if (user.role !== 'admin') throw badRequest('Los hijos e hijas ya ganan propinas; esta opción es solo para administradores');
      if ((earns ? 1 : 0) !== user.earns) {
        sets.push('earns = ?'); values.push(earns ? 1 : 0);
        changes.push(earns ? 'ahora gana propinas' : 'ya no gana propinas');
      }
    }
    if (body.pin !== undefined && body.pin !== '') {
      if (user.role !== 'child') throw badRequest('Los administradores usan contraseña, no PIN');
      sets.push('pin_hash = ?'); values.push(hashSecret(validPin(body.pin))); changes.push('PIN nuevo');
    }
    if (body.password !== undefined && body.password !== '') {
      if (user.role !== 'admin') throw badRequest('Los hijos usan PIN, no contraseña');
      sets.push('password_hash = ?'); values.push(hashSecret(requireString(body.password, 'La contraseña', { min: 8, max: 100 }))); changes.push('contraseña nueva');
    }
    if (body.active === true) {
      // Al reactivar, nos aseguramos de que los administradores sigan entrando con su contraseña.
    }

    if (sets.length) {
      values.push(id);
            db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...values);

      // Si un administrador cambia el PIN de un hijo, se cierran todas sus sesiones abiertas.
      if (changes.includes('PIN nuevo')) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      if (body.active === false) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      if (body.password !== undefined && body.password !== '' && id !== req.user.id) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      }
      logAudit(db, req.user.id, 'user.update', 'user', id, `${req.user.name} actualizó la cuenta de ${name}: ${changes.join(', ')}`);
    }
    const updated = getUser(id);
    res.json({ id: updated.id, name: updated.name, role: updated.role, color: updated.color, avatar: updated.avatar, active: updated.active, earns: !!updated.earns });
  });

  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) throw badRequest('No puedes eliminar tu propia cuenta');
    const user = getUser(id);
    if (!user) throw notFound('Esa cuenta no existe');
    if (user.role === 'admin' && otherActiveAdmins(id) < 1) throw badRequest('Debe quedar al menos un administrador');
    const rows = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM entries WHERE user_id = ? OR created_by = ?) +
           (SELECT COUNT(*) FROM payments WHERE user_id = ? OR created_by = ?) +
           (SELECT COUNT(*) FROM adjustments WHERE user_id = ? OR created_by = ?) +
           (SELECT COUNT(*) FROM goals WHERE user_id = ?) +
           (SELECT COUNT(*) FROM months WHERE closed_by = ?) AS n`,
      )
      .get(id, id, id, id, id, id, id, id);
    if (rows.n > 0) throw conflict('Esta cuenta tiene historial. Desactívala en lugar de eliminarla.');
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    logAudit(db, req.user.id, 'user.delete', 'user', id, `${req.user.name} eliminó la cuenta de ${user.name}`);
    res.json({ ok: true });
  });

  return router;
}

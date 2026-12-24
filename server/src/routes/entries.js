import express from 'express';
import {
  badRequest, conflict, forbidden, isPlainObject, notFound, requireDate, requireInt, requireString,
} from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { isMonthClosed } from '../ledger.js';
import { tx } from '../db.js';
import { logAudit } from '../audit.js';
import { diffDays, monthOf, nowIso, zonedNow } from '../util.js';
import { getTimezone } from '../views.js';

const MAX_COUNT = 20;

// Hijos e hijas siempre; administradores solo si tienen activado «También gana propinas».
function getPerson(db, id) {
  const user = db.prepare("SELECT id, name, role, active FROM users WHERE id = ? AND (role = 'child' OR earns = 1)").get(id);
  if (!user) throw badRequest('Esa persona no participa en las tareas');
  return user;
}

export function entryRoutes(db) {
  const router = express.Router();

  // Sumar o restar 1 a una tarea (idempotente por opId; sirve para modo sin conexión).
  router.post('/increment', requireAuth, (req, res) => {
    const body = req.body || {};
    const opId = requireString(body.opId, 'opId', { min: 8, max: 80 });
    const taskId = requireInt(body.taskId, 'La tarea', { min: 1 });
    const date = requireDate(body.date, 'La fecha');
    const delta = requireInt(body.delta, 'delta', { min: -1, max: 1 });
    if (delta === 0) throw badRequest('delta no válido');

    const isAdmin = req.user.role === 'admin';
    let targetId;
    if (isAdmin) {
      targetId = requireInt(body.userId, 'La persona', { min: 1 });
    } else {
      if (body.userId !== undefined && body.userId !== null && Number(body.userId) !== req.user.id) {
        throw forbidden('Solo puedes marcar tus propias tareas');
      }
      targetId = req.user.id;
    }
    const target = getPerson(db, targetId);
    if (!target.active) throw conflict('La cuenta está desactivada');

    const { year, month } = monthOf(date);
    if (isMonthClosed(db, year, month)) {
      throw conflict('El mes está cerrado. Un administrador puede reabrirlo.');
    }
    if (!isAdmin) {
      const today = zonedNow(getTimezone(db)).date;
      if (Math.abs(diffDays(date, today)) > 1) throw forbidden('Solo puedes marcar tareas de hoy');
    }

    const result = tx(db, () => {
      const duplicate = db.prepare('SELECT 1 AS x FROM entry_ops WHERE op_id = ?').get(opId);
      const existing = db.prepare('SELECT * FROM entries WHERE user_id = ? AND task_id = ? AND date = ?').get(targetId, taskId, date);
      if (duplicate) {
        return { count: existing ? existing.count : 0, duplicate: true, changed: false };
      }
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
      if (!task) throw notFound('La tarea no existe');
      if (task.deleted_at) throw conflict('La tarea fue eliminada');
      if (!task.active && delta > 0) throw conflict('La tarea está desactivada');

      const oldCount = existing ? existing.count : 0;
      const newCount = Math.max(0, Math.min(MAX_COUNT, oldCount + delta));
      const now = nowIso();
      if (newCount === 0) {
        if (existing) db.prepare('DELETE FROM entries WHERE id = ?').run(existing.id);
      } else if (existing) {
        db.prepare('UPDATE entries SET count = ?, updated_at = ? WHERE id = ?').run(newCount, now, existing.id);
      } else {
        db.prepare(
          'INSERT INTO entries (user_id, task_id, date, count, rate_cents, note, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, \'\', ?, ?, ?)',
        ).run(targetId, taskId, date, newCount, task.rate_cents, req.user.id, now, now);
      }
      db.prepare('INSERT INTO entry_ops (op_id, user_id, created_at) VALUES (?, ?, ?)').run(opId, req.user.id, now);
      if (newCount !== oldCount) {
        const who = isAdmin ? `${req.user.name} → ${target.name}` : req.user.name;
        logAudit(db, req.user.id, newCount > oldCount ? 'entry.add' : 'entry.remove', 'entry', taskId, `${who}: ${task.icon} ${task.name} ×${newCount} (${date})`, { userId: targetId, taskId, date, oldCount, newCount });
      }
      return { count: newCount, duplicate: false, changed: newCount !== oldCount };
    });

    res.json({ taskId, date, userId: targetId, ...result });
  });

  // Edición completa de un día (solo administradores).
  router.put('/day', requireAdmin, (req, res) => {
    const body = req.body || {};
    const userId = requireInt(body.userId, 'La persona', { min: 1 });
    const date = requireDate(body.date, 'La fecha');
    const target = getPerson(db, userId);
    if (!isPlainObject(body.counts)) throw badRequest('Faltan los recuentos del día');
    const notes = body.notes === undefined ? {} : body.notes;
    if (!isPlainObject(notes)) throw badRequest('Las notas no son válidas');
    const { year, month } = monthOf(date);
    if (isMonthClosed(db, year, month)) throw conflict('El mes está cerrado. Reábrelo para editarlo.');

    const tasks = new Map(db.prepare('SELECT * FROM tasks').all().map((t) => [t.id, t]));

    const changes = [];
    tx(db, () => {
      const now = nowIso();
      for (const [key, rawCount] of Object.entries(body.counts)) {
        const taskId = Number(key);
        if (!Number.isInteger(taskId) || taskId < 1) throw badRequest('Tarea no válida');
        const task = tasks.get(taskId);
        if (!task) throw badRequest('Una de las tareas no existe');
        const count = requireInt(rawCount, 'La cantidad', { min: 0, max: MAX_COUNT });
        if (task.deleted_at && count > 0) throw badRequest(`«${task.name}» está eliminada; no se le pueden añadir registros`);
        const rawNote = notes[key];
        if (rawNote !== undefined && typeof rawNote !== 'string') throw badRequest('La nota no es válida');
        const noteVal = rawNote !== undefined ? rawNote.trim().slice(0, 140) : undefined;

        const existing = db.prepare('SELECT * FROM entries WHERE user_id = ? AND task_id = ? AND date = ?').get(userId, taskId, date);
        const oldCount = existing ? existing.count : 0;
        if (count === 0) {
          if (existing) {
            db.prepare('DELETE FROM entries WHERE id = ?').run(existing.id);
            changes.push(`${task.name}: ${oldCount} → 0`);
          }
        } else if (existing) {
          const newNote = noteVal !== undefined ? noteVal : existing.note;
          if (existing.count !== count || existing.note !== newNote) {
            db.prepare('UPDATE entries SET count = ?, note = ?, updated_at = ? WHERE id = ?').run(count, newNote, now, existing.id);
            if (existing.count !== count) changes.push(`${task.name}: ${existing.count} → ${count}`);
          }
        } else {
          db.prepare(
            'INSERT INTO entries (user_id, task_id, date, count, rate_cents, note, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          ).run(userId, taskId, date, count, task.rate_cents, noteVal || '', req.user.id, now, now);
          changes.push(`${task.name}: 0 → ${count}`);
        }
      }
    });

    if (changes.length) {
      logAudit(db, req.user.id, 'entry.day', 'entry', userId, `${req.user.name} editó el día ${date} de ${target.name}: ${changes.join(', ')}`, { userId, date, changes });
    }
    res.json({ ok: true, changes: changes.length });
  });

  return router;
}

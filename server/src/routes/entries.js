import express from 'express';
import {
  badRequest, conflict, forbidden, isPlainObject, notFound, requireDate, requireInt, requireString,
} from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { isMonthClosed } from '../ledger.js';
import { getBoolSetting, tx } from '../db.js';
import { logAudit } from '../audit.js';
import { notifyAdmins, notifyUser } from '../push.js';
import { diffDays, monthOf, nowIso, weekStartMonday, weekSunday, zonedNow } from '../util.js';
import { getTimezone } from '../views.js';
import { parseSubtasks } from './tasks.js';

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
      if (task.frequency === 'weekly') throw badRequest('Las tareas semanales se revisan al final de la semana');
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
      return { count: newCount, duplicate: false, changed: newCount !== oldCount, taskFrequency: task.frequency || 'daily', taskName: task.name, taskIcon: task.icon, oldCount };
    });

    if (!isAdmin && result.changed && result.taskFrequency === 'special' && result.oldCount === 0 && result.count >= 1 && getBoolSetting(db, 'special_notify_enabled', true)) {
      void notifyAdmins(db, 'special', {
        title: `✨ ${target.name} completó «${result.taskName}»`,
        body: `Tarea especial marcada el ${date}.`,
        url: '/',
        tag: `especial-hecha-${taskId}-${targetId}-${date}`,
      });
    }

    res.json({ taskId, date, userId: targetId, count: result.count, duplicate: result.duplicate, changed: result.changed });
  });

  // Marcar o desmarcar una subtarea. Al completar la última, la tarea se marca automáticamente como hecha (×1).
  router.post('/subtask', requireAuth, (req, res) => {
    const body = req.body || {};
    const taskId = requireInt(body.taskId, 'La tarea', { min: 1 });
    const date = requireDate(body.date, 'La fecha');
    const subtask = requireString(body.subtask, 'La subtarea', { min: 1, max: 40 });
    const done = !!body.done;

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
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
      if (!task) throw notFound('La tarea no existe');
      if (task.deleted_at) throw conflict('La tarea fue eliminada');
      if (task.frequency === 'weekly') throw badRequest('Las tareas semanales se revisan al final de la semana');
      const allSubtasks = parseSubtasks(task.subtasks);
      if (!allSubtasks.includes(subtask)) throw badRequest('Esa subtarea no existe en la tarea');

      const existing = db.prepare('SELECT * FROM entries WHERE user_id = ? AND task_id = ? AND date = ?').get(targetId, taskId, date);
      const prog = db.prepare('SELECT subtasks_done FROM entry_subtasks WHERE user_id = ? AND task_id = ? AND date = ?').get(targetId, taskId, date);
      const prevDone = new Set(parseSubtasks(prog ? prog.subtasks_done : '[]').filter((s) => allSubtasks.includes(s)));
      if (done) prevDone.add(subtask);
      else prevDone.delete(subtask);

      const doneList = allSubtasks.filter((s) => prevDone.has(s));
      const allDone = allSubtasks.length > 0 && doneList.length === allSubtasks.length;
      const now = nowIso();
      const oldCount = existing ? existing.count : 0;
      const nextCount = allDone ? Math.max(1, oldCount) : 0;

      if (doneList.length === 0) {
        db.prepare('DELETE FROM entry_subtasks WHERE user_id = ? AND task_id = ? AND date = ?').run(targetId, taskId, date);
      } else {
        db.prepare(
          `INSERT INTO entry_subtasks (user_id, task_id, date, subtasks_done, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id, task_id, date) DO UPDATE SET subtasks_done = excluded.subtasks_done, updated_at = excluded.updated_at`,
        ).run(targetId, taskId, date, JSON.stringify(doneList), now);
      }

      if (nextCount === 0) {
        if (existing) db.prepare('DELETE FROM entries WHERE id = ?').run(existing.id);
      } else if (existing) {
        db.prepare('UPDATE entries SET count = ?, updated_at = ? WHERE id = ?').run(nextCount, now, existing.id);
      } else {
        db.prepare(
          'INSERT INTO entries (user_id, task_id, date, count, rate_cents, note, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, \'\', ?, ?, ?)',
        ).run(targetId, taskId, date, nextCount, task.rate_cents, req.user.id, now, now);
      }

      if (nextCount !== oldCount) {
        const who = isAdmin ? `${req.user.name} → ${target.name}` : req.user.name;
        logAudit(
          db, req.user.id, nextCount > oldCount ? 'entry.add' : 'entry.remove', 'entry', taskId,
          `${who}: ${task.icon} ${task.name} ${nextCount > 0 ? 'completada (todas las subtareas)' : 'desmarcada'} (${date})`,
        );
      }
      return {
        taskId, userId: targetId, date,
        subtasksDone: doneList, count: nextCount, completed: allDone,
        taskFrequency: task.frequency || 'daily', taskName: task.name, oldCount,
      };
    });

    if (!isAdmin && result.completed && result.oldCount === 0 && result.taskFrequency === 'special' && getBoolSetting(db, 'special_notify_enabled', true)) {
      void notifyAdmins(db, 'special', {
        title: `✨ ${target.name} completó «${result.taskName}»`,
        body: `Todas las subtareas listas (${date}).`,
        url: '/',
        tag: `especial-hecha-${taskId}-${targetId}-${date}`,
      });
    }

    res.json({
      taskId: result.taskId,
      userId: result.userId,
      date: result.date,
      subtasksDone: result.subtasksDone,
      count: result.count,
      completed: result.completed,
    });
  });

  // Revisión semanal (solo administradores). Se paga en el mes del DOMINGO (final de semana).
  router.post('/weekly', requireAdmin, (req, res) => {
    const body = req.body || {};
    const userId = requireInt(body.userId, 'La persona', { min: 1 });
    const taskId = requireInt(body.taskId, 'La tarea', { min: 1 });
    const refDate = requireDate(body.weekStart || body.date, 'La fecha de la semana');
    const status = String(body.status || '');
    if (!['pending', 'done', 'missed'].includes(status)) throw badRequest('Estado semanal no válido');

    const target = getPerson(db, userId);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL').get(taskId);
    if (!task) throw notFound('La tarea no existe');
    if (task.frequency !== 'weekly') throw badRequest('Esa tarea no es semanal');

    const weekStart = weekStartMonday(refDate);
    const sundayDate = weekSunday(weekStart);
    const { year, month } = monthOf(sundayDate);
    if (isMonthClosed(db, year, month)) {
      throw conflict('El mes del domingo de esa semana está cerrado. Reábrelo para editarlo.');
    }

    const now = nowIso();
    tx(db, () => {
      if (status === 'pending') {
        db.prepare('DELETE FROM weekly_reviews WHERE user_id = ? AND task_id = ? AND week_start = ?')
          .run(userId, taskId, weekStart);
      } else {
        db.prepare(
          `INSERT INTO weekly_reviews (user_id, task_id, week_start, sunday_date, status, rate_cents, reviewed_by, reviewed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, task_id, week_start) DO UPDATE SET
             status = excluded.status,
             sunday_date = excluded.sunday_date,
             rate_cents = excluded.rate_cents,
             reviewed_by = excluded.reviewed_by,
             reviewed_at = excluded.reviewed_at`,
        ).run(userId, taskId, weekStart, sundayDate, status, task.rate_cents, req.user.id, now);
      }
      const label = status === 'done' ? 'cumplida' : status === 'missed' ? 'no cumplida' : 'pendiente';
      logAudit(db, req.user.id, 'weekly.review', 'task', taskId, `${req.user.name} marcó «${task.name}» de ${target.name} (${weekStart}) como ${label}`);
    });

    if (status === 'done' || status === 'missed') {
      void notifyUser(db, userId, 'weekly', {
        title: status === 'done' ? `🎉 ¡Tarea semanal cumplida!` : `Revisión semanal: ${task.name}`,
        body: status === 'done'
          ? `${task.icon} ${task.name} aprobada por ${req.user.name}.`
          : `${req.user.name} la ha marcado como no cumplida esta semana.`,
        url: '/',
        tag: `semanal-${taskId}-${weekStart}`,
      });
    }

    res.json({ userId, taskId, weekStart, sundayDate, status, rateCents: task.rate_cents });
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

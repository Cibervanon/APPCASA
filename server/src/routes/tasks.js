import express from 'express';
import {
  badRequest, conflict, notFound, requireBool, requireInt, requireString,
} from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { logAudit } from '../audit.js';
import { isMonthClosed } from '../ledger.js';
import { getBoolSetting, tx } from '../db.js';
import { notifyChildren } from '../push.js';
import { fmtEur, isDateStr, monthOf, nowIso, zonedNow } from '../util.js';
import { getTimezone } from '../views.js';

const ICON_MAX = 12;
const FREQUENCIES = new Set(['daily', 'weekly', 'special']);

export function parseSubtasks(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  let arr = raw;
  if (typeof raw === 'string') {
    try { arr = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(arr)) throw badRequest('Las subtareas no son válidas');
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const label = String(item ?? '').trim().slice(0, 40);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
    if (out.length >= 12) break;
  }
  return out;
}

export function taskRoutes(db) {
  const router = express.Router();

  const view = (t) => ({
    id: t.id, name: t.name, icon: t.icon, rateCents: t.rate_cents,
    active: !!t.active, sortOrder: t.sort_order,
    frequency: FREQUENCIES.has(t.frequency) ? t.frequency : 'daily',
    subtasks: parseSubtasks(t.subtasks),
    specialDate: t.special_date || null,
  });

  router.get('/', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY sort_order, id')
      .all();
    res.json(rows.map(view));
  });

  router.post('/', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = requireString(body.name, 'El nombre de la tarea', { min: 1, max: 40 });
    const icon = body.icon !== undefined ? requireString(body.icon, 'El icono', { min: 1, max: ICON_MAX }) : '✅';
    const rateCents = requireInt(body.rateCents, 'La tarifa', { min: 0, max: 100000 });
    const active = body.active !== undefined ? requireBool(body.active, 'activa') : true;
    const frequency = body.frequency !== undefined ? String(body.frequency) : 'daily';
    if (!FREQUENCIES.has(frequency)) throw badRequest('Frecuencia no válida');
    const subtasks = body.subtasks !== undefined ? parseSubtasks(body.subtasks) : [];
    let specialDate = null;
    if (frequency === 'special') {
      specialDate = body.specialDate && isDateStr(String(body.specialDate))
        ? String(body.specialDate)
        : zonedNow(getTimezone(db)).date;
    }
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM tasks').get().m;
    const now = nowIso();
    const info = db
      .prepare('INSERT INTO tasks (name, icon, rate_cents, active, sort_order, frequency, subtasks, special_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(name, icon, rateCents, active ? 1 : 0, maxOrder + 1, frequency, JSON.stringify(subtasks), specialDate, now);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(info.lastInsertRowid));
    const kindLabel = frequency === 'weekly' ? ' (semanal)' : frequency === 'special' ? ' (especial)' : '';
    logAudit(db, req.user.id, 'task.create', 'task', task.id, `${req.user.name} creó la tarea «${name}»${kindLabel} (${fmtEur(rateCents)})`);

    if (frequency === 'special' && active && getBoolSetting(db, 'special_notify_enabled', true)) {
      void notifyChildren(db, 'special', {
        title: `✨ Nueva tarea especial: ${icon} ${name}`,
        body: rateCents > 0 ? `Vale ${fmtEur(rateCents)}. ¡Échale un ojo en Hoy!` : '¡Échale un ojo en Hoy!',
        url: '/',
        tag: `especial-${task.id}`,
      }, { excludeUserId: req.user.id });
    }

    res.status(201).json(view(task));
  });

  router.patch('/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!task) throw notFound('Esa tarea no existe');
    const body = req.body || {};
    const sets = [];
    const values = [];
    const changes = [];

    if (body.name !== undefined) {
      const name = requireString(body.name, 'El nombre de la tarea', { min: 1, max: 40 });
      if (name !== task.name) { sets.push('name = ?'); values.push(name); changes.push('nombre'); }
    }
    if (body.icon !== undefined) {
      const icon = requireString(body.icon, 'El icono', { min: 1, max: ICON_MAX });
      if (icon !== task.icon) { sets.push('icon = ?'); values.push(icon); changes.push('icono'); }
    }
    if (body.active !== undefined) {
      const active = requireBool(body.active, 'activa');
      if ((active ? 1 : 0) !== task.active) { sets.push('active = ?'); values.push(active ? 1 : 0); changes.push(active ? 'activada' : 'desactivada'); }
    }
    if (body.frequency !== undefined) {
      const frequency = String(body.frequency);
      if (!FREQUENCIES.has(frequency)) throw badRequest('Frecuencia no válida');
      if (frequency !== (task.frequency || 'daily')) {
        sets.push('frequency = ?'); values.push(frequency); changes.push(`tipo ${frequency}`);
        if (frequency !== 'special') {
          sets.push('special_date = ?'); values.push(null);
        } else if (!task.special_date && body.specialDate === undefined) {
          sets.push('special_date = ?'); values.push(zonedNow(getTimezone(db)).date);
        }
      }
    }
    if (body.specialDate !== undefined) {
      const sd = body.specialDate ? String(body.specialDate) : null;
      if (sd && !isDateStr(sd)) throw badRequest('La fecha especial no es válida');
      if (sd !== (task.special_date || null)) { sets.push('special_date = ?'); values.push(sd); changes.push('fecha especial'); }
    }
    if (body.subtasks !== undefined) {
      const subtasks = parseSubtasks(body.subtasks);
      const serialized = JSON.stringify(subtasks);
      if (serialized !== (task.subtasks || '[]')) {
        sets.push('subtasks = ?'); values.push(serialized); changes.push('subtareas');
      }
    }
    let rateChanged = false;
    let newRate = task.rate_cents;
    if (body.rateCents !== undefined) {
      newRate = requireInt(body.rateCents, 'La tarifa', { min: 0, max: 100000 });
      if (newRate !== task.rate_cents) {
        rateChanged = true;
        sets.push('rate_cents = ?'); values.push(newRate);
      }
    }

    let updatedEntries = 0;
    tx(db, () => {
      if (sets.length) {
        const allSets = [...sets];
        const allValues = [...values];
        allValues.push(id);
        db.prepare(`UPDATE tasks SET ${allSets.join(', ')} WHERE id = ?`).run(...allValues);
      }
      if (rateChanged && body.applyToOpenMonths !== false) {
        const now = nowIso();
        const upd = db.prepare('UPDATE entries SET rate_cents = ?, updated_at = ? WHERE id = ?');
        for (const e of db.prepare('SELECT id, date FROM entries WHERE task_id = ?').all(id)) {
          const { year, month } = monthOf(e.date);
          if (!isMonthClosed(db, year, month)) {
            upd.run(newRate, now, e.id);
            updatedEntries++;
          }
        }
        const updWeekly = db.prepare('UPDATE weekly_reviews SET rate_cents = ? WHERE id = ?');
        for (const w of db.prepare('SELECT id, sunday_date FROM weekly_reviews WHERE task_id = ?').all(id)) {
          const { year, month } = monthOf(w.sunday_date);
          if (!isMonthClosed(db, year, month)) {
            updWeekly.run(newRate, w.id);
            updatedEntries++;
          }
        }
      }
      if (rateChanged) changes.push(`tarifa ${fmtEur(task.rate_cents)} → ${fmtEur(newRate)}${updatedEntries ? ` (aplicada a ${updatedEntries} registros de meses abiertos)` : ''}`);
      if (changes.length) {
        logAudit(db, req.user.id, 'task.update', 'task', id, `${req.user.name} editó la tarea «${task.name}»: ${changes.join(', ')}`);
      }
    });

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    res.json({ ...view(updated), updatedEntries });
  });

  router.post('/reorder', requireAdmin, (req, res) => {
    const ids = req.body && req.body.ids;
    if (!Array.isArray(ids) || ids.some((x) => !Number.isInteger(x))) throw badRequest('El orden no es válido');
    const existing = db.prepare('SELECT id FROM tasks WHERE deleted_at IS NULL').all().map((t) => t.id);
    const wanted = ids.filter((id) => existing.includes(id));
    if (wanted.length !== existing.length || new Set(wanted).size !== wanted.length) {
      throw conflict('La lista de tareas ha cambiado. Recarga e inténtalo de nuevo.');
    }
    tx(db, () => {
      const upd = db.prepare('UPDATE tasks SET sort_order = ? WHERE id = ?');
      wanted.forEach((id, i) => upd.run(i + 1, id));
    });
    res.json({ ok: true });
  });

  router.delete('/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!task) throw notFound('Esa tarea no existe');
    // Borrado lógico: desaparece de la app, pero el historial de meses se conserva.
    db.prepare('UPDATE tasks SET deleted_at = ?, active = 0 WHERE id = ?').run(nowIso(), id);
    logAudit(db, req.user.id, 'task.delete', 'task', id, `${req.user.name} eliminó la tarea «${task.name}» (su historial se conserva)`);
    res.json({ ok: true });
  });

  return router;
}

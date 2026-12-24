import express from 'express';
import {
  badRequest, forbidden, notFound, requireDate, requireInt, requireString,
} from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { allBalances, listChildren, moneyView } from '../ledger.js';
import { getTimezone } from '../views.js';
import { logAudit } from '../audit.js';
import { fmtEur, nowIso, zonedNow } from '../util.js';

// Hijos e hijas siempre; administradores solo si tienen activado «También gana propinas».
function getPerson(db, id) {
  const user = db.prepare("SELECT id, name, role, active FROM users WHERE id = ? AND (role = 'child' OR earns = 1)").get(id);
  if (!user) throw badRequest('Esa persona no participa en las tareas');
  return user;
}

export function moneyRoutes(db) {
  const router = express.Router();
  const now = () => zonedNow(getTimezone(db));

  function parseYear(value) {
    if (value === undefined || value === '') return now().year;
    return requireInt(value, 'El año', { min: 2000, max: 2100 });
  }

  router.get('/money', requireAuth, (req, res) => {
    res.json(moneyView(db, parseYear(req.query.year), now()));
  });

  // ---- Pagos ----
  router.post('/payments', requireAdmin, (req, res) => {
    const body = req.body || {};
    const child = getPerson(db, requireInt(body.userId, 'La persona', { min: 1 }));
    const amountCents = requireInt(body.amountCents, 'El importe', { min: 1, max: 10000000 });
    const date = requireDate(body.date || now().date, 'La fecha');
    const note = body.note !== undefined ? requireString(body.note, 'La nota', { min: 0, max: 120 }) : '';
    const info = db
      .prepare('INSERT INTO payments (user_id, amount_cents, date, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(child.id, amountCents, date, note, req.user.id, nowIso());
    logAudit(db, req.user.id, 'payment.create', 'payment', Number(info.lastInsertRowid), `${req.user.name} registró un pago de ${fmtEur(amountCents)} a ${child.name}`);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.delete('/payments/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT p.*, u.name AS childName FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?').get(id);
    if (!row) throw notFound('Ese pago no existe');
    db.prepare('DELETE FROM payments WHERE id = ?').run(id);
    logAudit(db, req.user.id, 'payment.delete', 'payment', id, `${req.user.name} eliminó un pago de ${fmtEur(row.amount_cents)} a ${row.childName}`);
    res.json({ ok: true });
  });

  // ---- Ajustes (bonificaciones y descuentos) ----
  router.post('/adjustments', requireAdmin, (req, res) => {
    const body = req.body || {};
    const child = getPerson(db, requireInt(body.userId, 'La persona', { min: 1 }));
    const amountCents = requireInt(body.amountCents, 'El importe', { min: -10000000, max: 10000000 });
    if (amountCents === 0) throw badRequest('El importe no puede ser cero');
    const reason = requireString(body.reason, 'El motivo', { min: 1, max: 100 });
    const date = requireDate(body.date || now().date, 'La fecha');
    const info = db
      .prepare('INSERT INTO adjustments (user_id, amount_cents, reason, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(child.id, amountCents, reason, date, req.user.id, nowIso());
    logAudit(db, req.user.id, 'adjustment.create', 'adjustment', Number(info.lastInsertRowid), `${req.user.name} aplicó un ajuste a ${child.name}: ${amountCents > 0 ? '+' : ''}${fmtEur(amountCents)} (${reason})`);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  router.delete('/adjustments/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT a.*, u.name AS childName FROM adjustments a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(id);
    if (!row) throw notFound('Ese ajuste no existe');
    db.prepare('DELETE FROM adjustments WHERE id = ?').run(id);
    logAudit(db, req.user.id, 'adjustment.delete', 'adjustment', id, `${req.user.name} eliminó un ajuste de ${fmtEur(row.amount_cents)} a ${row.childName}`);
    res.json({ ok: true });
  });

  // ---- Metas de ahorro ----
  const goalView = (g) => ({
    id: g.id, userId: g.user_id, name: g.name, icon: g.icon, targetCents: g.target_cents, createdAt: g.created_at,
  });

  router.get('/goals', requireAuth, (req, res) => {
    const goals = db.prepare('SELECT * FROM goals ORDER BY user_id, id').all().map(goalView);
    const balances = allBalances(db);
    const children = listChildren(db, { activeOnly: true }).map((c) => ({
      userId: c.id, name: c.name, color: c.color, avatar: c.avatar,
      balanceCents: balances.get(c.id)?.balance || 0,
    }));
    res.json({ goals, children });
  });

  router.post('/goals', requireAuth, (req, res) => {
    const body = req.body || {};
    let targetId;
    if (req.user.role === 'admin') {
      targetId = requireInt(body.userId, 'La persona', { min: 1 });
    } else {
      if (body.userId !== undefined && body.userId !== null && Number(body.userId) !== req.user.id) {
        throw forbidden('Solo puedes crear metas para ti');
      }
      targetId = req.user.id;
    }
    const child = getPerson(db, targetId);
    if (!child.active) throw badRequest('La cuenta está desactivada');
    const name = requireString(body.name, 'El nombre de la meta', { min: 1, max: 40 });
    const icon = body.icon !== undefined ? requireString(body.icon, 'El icono', { min: 1, max: 12 }) : '🎯';
    const targetCents = requireInt(body.targetCents, 'El importe', { min: 100, max: 10000000 });
    const info = db
      .prepare('INSERT INTO goals (user_id, name, icon, target_cents, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(targetId, name, icon, targetCents, nowIso());
    const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(Number(info.lastInsertRowid));
    logAudit(db, req.user.id, 'goal.create', 'goal', goal.id, `${req.user.name} creó la meta «${name}» (${fmtEur(targetCents)}) para ${child.name}`);
    res.status(201).json(goalView(goal));
  });

  function ownedGoal(req) {
    const id = Number(req.params.id);
    const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(id);
    if (!goal) throw notFound('Esa meta no existe');
    if (req.user.role !== 'admin' && goal.user_id !== req.user.id) throw forbidden('Solo puedes cambiar tus propias metas');
    return goal;
  }

  router.patch('/goals/:id', requireAuth, (req, res) => {
    const goal = ownedGoal(req);
    const body = req.body || {};
    const sets = [];
    const values = [];
    if (body.name !== undefined) {
      sets.push('name = ?'); values.push(requireString(body.name, 'El nombre de la meta', { min: 1, max: 40 }));
    }
    if (body.icon !== undefined) {
      sets.push('icon = ?'); values.push(requireString(body.icon, 'El icono', { min: 1, max: 12 }));
    }
    if (body.targetCents !== undefined) {
      sets.push('target_cents = ?'); values.push(requireInt(body.targetCents, 'El importe', { min: 100, max: 10000000 }));
    }
    if (sets.length) {
      values.push(goal.id);
      db.prepare(`UPDATE goals SET ${sets.join(', ')} WHERE id = ?`).run(...values);
    }
    res.json(goalView(db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id)));
  });

  router.delete('/goals/:id', requireAuth, (req, res) => {
    const goal = ownedGoal(req);
    db.prepare('DELETE FROM goals WHERE id = ?').run(goal.id);
    logAudit(db, req.user.id, 'goal.delete', 'goal', goal.id, `${req.user.name} eliminó la meta «${goal.name}»`);
    res.json({ ok: true });
  });

  return router;
}

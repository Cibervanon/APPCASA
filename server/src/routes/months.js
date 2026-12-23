import express from 'express';
import { badRequest, conflict, requireInt } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { isMonthClosed, monthView, openMonthSummary, yearHistory, getClosedMonth } from '../ledger.js';
import { homeData, achievementsView, getTimezone } from '../views.js';
import { getSetting, tx } from '../db.js';
import { logAudit } from '../audit.js';
import { isDateStr, monthNameEs, nowIso, zonedNow } from '../util.js';

export function parseYearMonth(source) {
  const year = requireInt(source.year, 'El año', { min: 2000, max: 2100 });
  const month = requireInt(source.month, 'El mes', { min: 1, max: 12 });
  return { year, month };
}

export function monthRoutes(db) {
  const router = express.Router();
  const now = () => zonedNow(getTimezone(db));

  router.get('/month', requireAuth, (req, res) => {
    const { year, month } = parseYearMonth(req.query);
    res.json(monthView(db, year, month, { isAdmin: req.user.role === 'admin', now: now() }));
  });

  router.post('/month/close', requireAdmin, (req, res) => {
    const { year, month } = parseYearMonth(req.body || {});
    if (isMonthClosed(db, year, month)) throw conflict('Ese mes ya está cerrado');
    const summary = openMonthSummary(db, year, month);
    const stamp = nowIso();
    tx(db, () => {
      db.prepare(
        `INSERT INTO months (year, month, status, snapshot, closed_at, closed_by) VALUES (?, ?, 'closed', ?, ?, ?)
         ON CONFLICT(year, month) DO UPDATE SET status = 'closed', snapshot = excluded.snapshot, closed_at = excluded.closed_at, closed_by = excluded.closed_by`,
      ).run(year, month, JSON.stringify({ children: summary.children }), stamp, req.user.id);
      logAudit(db, req.user.id, 'month.close', 'month', `${year}-${month}`, `${req.user.name} cerró ${monthNameEs(month)} de ${year}`, { year, month });
    });
    res.json(monthView(db, year, month, { isAdmin: true, now: now() }));
  });

  router.post('/month/reopen', requireAdmin, (req, res) => {
    const { year, month } = parseYearMonth(req.body || {});
    if (!getClosedMonth(db, year, month)) throw conflict('Ese mes no está cerrado');
    tx(db, () => {
      db.prepare("UPDATE months SET status = 'open', snapshot = NULL, closed_at = NULL, closed_by = NULL WHERE year = ? AND month = ?").run(year, month);
      logAudit(db, req.user.id, 'month.reopen', 'month', `${year}-${month}`, `${req.user.name} reabrió ${monthNameEs(month)} de ${year}`, { year, month });
    });
    res.json(monthView(db, year, month, { isAdmin: true, now: now() }));
  });

  router.get('/home', requireAuth, (req, res) => {
    const tz = getTimezone(db);
    const today = zonedNow(tz).date;
    let date = req.query.date;
    if (date === undefined || date === '') date = today;
    if (!isDateStr(date)) throw badRequest('La fecha no es válida');
    res.json(homeData(db, date, req.user));
  });

  router.get('/achievements', requireAuth, (req, res) => {
    const tz = getTimezone(db);
    let date = req.query.date || zonedNow(tz).date;
    if (!isDateStr(date)) throw badRequest('La fecha no es válida');
    res.json(achievementsView(db, date));
  });

  router.get('/history', requireAuth, (req, res) => {
    const n = now();
    let year = req.query.year === undefined || req.query.year === '' ? n.year : requireInt(req.query.year, 'El año', { min: 2000, max: 2100 });
    res.json(yearHistory(db, year, n));
  });

  return router;
}

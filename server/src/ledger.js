import { dateStr, daysInMonth, monthOf, weekdayOf } from './util.js';

const pad2 = (n) => String(n).padStart(2, '0');

export function getClosedMonth(db, year, month) {
  const row = db.prepare('SELECT * FROM months WHERE year = ? AND month = ?').get(year, month);
  return row && row.status === 'closed' ? row : null;
}

export function isMonthClosed(db, year, month) {
  return !!getClosedMonth(db, year, month);
}

// Personas que participan en las tareas: los hijos e hijas y los administradores
// que tienen activado «También gana propinas» (earns = 1).
export function listChildren(db, { activeOnly = false } = {}) {
  return db
    .prepare(
      `SELECT id, name, color, avatar, active FROM users
       WHERE (role = 'child' OR earns = 1) ${activeOnly ? 'AND active = 1' : ''}
       ORDER BY CASE role WHEN 'child' THEN 0 ELSE 1 END, id`,
    )
    .all()
    .map((c) => ({ ...c, active: !!c.active }));
}

export function monthRange(year, month) {
  return { from: dateStr(year, month, 1), to: dateStr(year, month, daysInMonth(year, month)) };
}

// Resumen de un mes abierto, calculado en directo desde los registros.
export function openMonthSummary(db, year, month) {
  const { from, to } = monthRange(year, month);
  const taskRows = db
    .prepare('SELECT id, name, icon, rate_cents, active, sort_order, deleted_at, frequency FROM tasks ORDER BY sort_order, id')
    .all();
  const entries = db
    .prepare('SELECT user_id, task_id, count, rate_cents FROM entries WHERE date BETWEEN ? AND ?')
    .all(from, to);
  const weeklyDone = db
    .prepare("SELECT user_id, task_id, rate_cents FROM weekly_reviews WHERE status = 'done' AND sunday_date BETWEEN ? AND ?")
    .all(from, to);
  const children = listChildren(db);
  const byChild = new Map(children.map((c) => [c.id, new Map()]));

  for (const e of entries) {
    const map = byChild.get(e.user_id);
    if (!map) continue;
    let agg = map.get(e.task_id);
    if (!agg) {
      agg = { count: 0, amountCents: 0, rates: new Set() };
      map.set(e.task_id, agg);
    }
    agg.count += e.count;
    agg.amountCents += e.count * e.rate_cents;
    agg.rates.add(e.rate_cents);
  }
  for (const w of weeklyDone) {
    const map = byChild.get(w.user_id);
    if (!map) continue;
    let agg = map.get(w.task_id);
    if (!agg) {
      agg = { count: 0, amountCents: 0, rates: new Set() };
      map.set(w.task_id, agg);
    }
    agg.count += 1;
    agg.amountCents += w.rate_cents;
    agg.rates.add(w.rate_cents);
  }

  const result = [];
  for (const c of children) {
    const aggMap = byChild.get(c.id);
    const rows = [];
    let totalCents = 0;
    let totalCount = 0;
    for (const t of taskRows) {
      const agg = aggMap.get(t.id);
      const count = agg ? agg.count : 0;
      const deleted = !!t.deleted_at;
      if (deleted && count === 0) continue;
      if (!t.active && !deleted && count === 0) continue;
      const rateCents = count === 0 ? t.rate_cents : agg.rates.size === 1 ? [...agg.rates][0] : null;
      const amountCents = agg ? agg.amountCents : 0;
      rows.push({
        taskId: t.id, name: t.name, icon: t.icon, count, rateCents, amountCents,
        active: !!t.active, deleted, frequency: t.frequency || 'daily',
      });
      totalCents += amountCents;
      totalCount += count;
    }
    if (!c.active && totalCount === 0) continue;
    result.push({
      userId: c.id, name: c.name, color: c.color, avatar: c.avatar,
      active: c.active, rows, totalCents, totalCount,
    });
  }
  return { year, month, children: result };
}

// Vista completa de un mes (resumen + registro diario) para la API.
export function monthView(db, year, month, { isAdmin = false, now = null } = {}) {
  const closedRow = getClosedMonth(db, year, month);
  let summary;
  let closedBy = null;
  if (closedRow) {
    summary = JSON.parse(closedRow.snapshot);
    if (closedRow.closed_by) {
      const u = db.prepare('SELECT name FROM users WHERE id = ?').get(closedRow.closed_by);
      closedBy = u ? u.name : null;
    }
  } else {
    summary = openMonthSummary(db, year, month);
  }

  const { from, to } = monthRange(year, month);
  const allTasks = db
    .prepare('SELECT id, name, icon, rate_cents, active, sort_order, deleted_at, frequency FROM tasks ORDER BY sort_order, id')
    .all();
  const entries = db
    .prepare('SELECT user_id, task_id, date, count, rate_cents, note FROM entries WHERE date BETWEEN ? AND ?')
    .all(from, to);
  const weeklyDone = db
    .prepare("SELECT user_id, task_id, sunday_date AS date, rate_cents FROM weekly_reviews WHERE status = 'done' AND sunday_date BETWEEN ? AND ?")
    .all(from, to);

  // Tareas que se muestran: todas las no eliminadas y las eliminadas que tengan registros ese mes.
  const snapshotRows = summary.children.flatMap((c) => c.rows || []);
  const referenced = new Set([
    ...entries.map((e) => e.task_id),
    ...weeklyDone.map((w) => w.task_id),
    ...snapshotRows.map((r) => r.taskId),
  ]);
  const tasks = allTasks
    .filter((t) => !t.deleted_at || referenced.has(t.id))
    .map((t) => ({
      id: t.id, name: t.name, icon: t.icon, rateCents: t.rate_cents,
      active: !!t.active, deleted: !!t.deleted_at, frequency: t.frequency || 'daily',
    }));

  const childIds = summary.children.map((c) => c.userId);
  const days = [];
  const dayIndex = new Map();
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const ds = dateStr(year, month, d);
    const byChild = {};
    for (const id of childIds) byChild[id] = { counts: {}, notes: {}, totalCents: 0, totalCount: 0 };
    const day = { date: ds, weekday: weekdayOf(ds), byChild };
    days.push(day);
    dayIndex.set(ds, day);
  }
  for (const e of entries) {
    const day = dayIndex.get(e.date);
    if (!day) continue;
    const cell = day.byChild[e.user_id];
    if (!cell) continue;
    cell.counts[e.task_id] = (cell.counts[e.task_id] || 0) + e.count;
    if (e.note) cell.notes[e.task_id] = e.note;
    cell.totalCents += e.count * e.rate_cents;
    cell.totalCount += e.count;
  }
  for (const w of weeklyDone) {
    const day = dayIndex.get(w.date);
    if (!day) continue;
    const cell = day.byChild[w.user_id];
    if (!cell) continue;
    cell.counts[w.task_id] = (cell.counts[w.task_id] || 0) + 1;
    cell.totalCents += w.rate_cents;
    cell.totalCount += 1;
  }

  const isCurrent = !!now && now.year === year && now.month === month;
  return {
    year, month,
    status: closedRow ? 'closed' : 'open',
    closedAt: closedRow ? closedRow.closed_at : null,
    closedBy,
    isCurrent,
    tasks,
    children: summary.children,
    days,
    canEdit: !!isAdmin && !closedRow,
  };
}

// Dinero ganado por cada hijo en todos los meses (cerrados usan su foto; abiertos se calculan).
export function allEarned(db) {
  const earned = new Map();
  const closedKeys = new Set();
  for (const m of db.prepare("SELECT year, month, snapshot FROM months WHERE status = 'closed'").all()) {
    closedKeys.add(`${m.year}-${m.month}`);
    let snap;
    try { snap = JSON.parse(m.snapshot); } catch { continue; }
    for (const c of snap.children || []) {
      earned.set(c.userId, (earned.get(c.userId) || 0) + c.totalCents);
    }
  }
  const openMonths = new Set();
  for (const { ym } of db.prepare('SELECT DISTINCT substr(date, 1, 7) AS ym FROM entries').all()) openMonths.add(ym);
  for (const { ym } of db.prepare("SELECT DISTINCT substr(sunday_date, 1, 7) AS ym FROM weekly_reviews WHERE status = 'done'").all()) openMonths.add(ym);
  for (const ym of openMonths) {
    const [y, m] = ym.split('-').map(Number);
    if (closedKeys.has(`${y}-${m}`)) continue;
    const summary = openMonthSummary(db, y, m);
    for (const c of summary.children) {
      earned.set(c.userId, (earned.get(c.userId) || 0) + c.totalCents);
    }
  }
  return earned;
}

export function allBalances(db) {
  const earned = allEarned(db);
  const paid = new Map();
  for (const r of db.prepare('SELECT user_id, SUM(amount_cents) AS s FROM payments GROUP BY user_id').all()) {
    paid.set(r.user_id, Number(r.s) || 0);
  }
  const adj = new Map();
  for (const r of db.prepare('SELECT user_id, SUM(amount_cents) AS s FROM adjustments GROUP BY user_id').all()) {
    adj.set(r.user_id, Number(r.s) || 0);
  }
  const ids = new Set([
    ...earned.keys(), ...paid.keys(), ...adj.keys(),
    ...db.prepare("SELECT id FROM users WHERE role = 'child' OR earns = 1").all().map((u) => u.id),
  ]);
  const out = new Map();
  for (const id of ids) {
    const e = earned.get(id) || 0;
    const p = paid.get(id) || 0;
    const a = adj.get(id) || 0;
    out.set(id, { earned: e, paid: p, adjustments: a, balance: e + a - p });
  }
  return out;
}

export function yearHistory(db, year, now) {
  const children = listChildren(db);
  const sumCache = new Map();
  const getOpen = (m) => {
    if (!sumCache.has(m)) sumCache.set(m, openMonthSummary(db, year, m));
    return sumCache.get(m);
  };
  const closed = new Map();
  for (const r of db.prepare("SELECT month, snapshot FROM months WHERE year = ? AND status = 'closed'").all(year)) {
    try { closed.set(r.month, JSON.parse(r.snapshot)); } catch { /* ignorar */ }
  }

  const out = [];
  for (const c of children) {
    const months = [];
    let yearTotalCents = 0;
    let yearTotalCount = 0;
    for (let m = 1; m <= 12; m++) {
      let totalCents = 0;
      let totalCount = 0;
      let status;
      if (closed.has(m)) {
        status = 'closed';
        const row = (closed.get(m).children || []).find((x) => x.userId === c.id);
        if (row) { totalCents = row.totalCents; totalCount = row.totalCount; }
      } else {
        const row = getOpen(m).children.find((x) => x.userId === c.id);
        if (row) { totalCents = row.totalCents; totalCount = row.totalCount; }
        status = year < now.year || (year === now.year && m <= now.month) ? 'open' : 'future';
      }
      months.push({ month: m, status, totalCents, totalCount });
      yearTotalCents += totalCents;
      yearTotalCount += totalCount;
    }
    if (!c.active && yearTotalCount === 0) continue;
    out.push({
      userId: c.id, name: c.name, color: c.color, avatar: c.avatar, active: c.active,
      months, yearTotalCents, yearTotalCount,
    });
  }
  return { year, children: out };
}

export function moneyView(db, year, now) {
  const history = yearHistory(db, year, now);
  const balances = allBalances(db);
  const children = [];
  for (const c of history.children) {
    const b = balances.get(c.userId) || { earned: 0, paid: 0, adjustments: 0, balance: 0 };
    const payments = db
      .prepare(
        `SELECT p.id, p.amount_cents AS amountCents, p.date, p.note, p.created_at AS createdAt, u.name AS createdByName
         FROM payments p LEFT JOIN users u ON u.id = p.created_by
         WHERE p.user_id = ? ORDER BY p.date DESC, p.id DESC`,
      )
      .all(c.userId);
    const adjustments = db
      .prepare(
        `SELECT a.id, a.amount_cents AS amountCents, a.reason, a.date, a.created_at AS createdAt, u.name AS createdByName
         FROM adjustments a LEFT JOIN users u ON u.id = a.created_by
         WHERE a.user_id = ? ORDER BY a.date DESC, a.id DESC`,
      )
      .all(c.userId);
    children.push({
      ...c,
      totalEarnedCents: b.earned,
      totalPaidCents: b.paid,
      adjustmentsCents: b.adjustments,
      balanceCents: b.balance,
      payments,
      adjustments,
    });
  }
  return { year, children };
}

export { monthOf };

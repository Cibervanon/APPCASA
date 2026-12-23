import { getSetting } from './db.js';
import { getClosedMonth, isMonthClosed, listChildren, allBalances, openMonthSummary } from './ledger.js';
import { childStats, vacationInfo } from './stats.js';
import { monthOf, zonedNow } from './util.js';

export function getTimezone(db) {
  return getSetting(db, 'timezone', 'Europe/Madrid') || 'Europe/Madrid';
}

export function homeData(db, date, reqUser) {
  const tz = getTimezone(db);
  const now = zonedNow(tz);
  const { year, month } = monthOf(date);
  const closedRow = getClosedMonth(db, year, month);
  const summary = closedRow ? JSON.parse(closedRow.snapshot) : openMonthSummary(db, year, month);
  const monthTotals = new Map(summary.children.map((c) => [c.userId, c.totalCents]));
  const balances = allBalances(db);
  const tasks = db
    .prepare('SELECT id, name, icon, rate_cents, active, sort_order, deleted_at FROM tasks ORDER BY sort_order, id')
    .all()
    .filter((t) => !t.deleted_at && t.active)
    .map((t) => ({ id: t.id, name: t.name, icon: t.icon, rateCents: t.rate_cents, active: true, deleted: false }));

  const todayEntries = db
    .prepare('SELECT user_id, task_id, count, rate_cents, note FROM entries WHERE date = ?')
    .all(date);
  const byChild = new Map();
  for (const e of todayEntries) {
    if (!byChild.has(e.user_id)) byChild.set(e.user_id, []);
    byChild.get(e.user_id).push(e);
  }

  const children = listChildren(db, { activeOnly: true }).map((c) => {
    const entries = byChild.get(c.id) || [];
    const counts = {};
    const notes = {};
    let totalCents = 0;
    let totalCount = 0;
    for (const e of entries) {
      counts[e.task_id] = e.count;
      if (e.note) notes[e.task_id] = e.note;
      totalCents += e.count * e.rate_cents;
      totalCount += e.count;
    }
    const stats = childStats(db, c.id, date);
    const bal = balances.get(c.id);
    return {
      id: c.id, name: c.name, color: c.color, avatar: c.avatar,
      counts, notes, totalCents, totalCount,
      streak: stats.streak,
      monthCents: monthTotals.get(c.id) || 0,
      balanceCents: bal ? bal.balance : 0,
      totalHistorical: stats.totalCount,
    };
  });

  return {
    date,
    today: now.date,
    timezone: tz,
    monthClosed: !!closedRow,
    vacation: vacationInfo(db, date),
    tasks,
    children,
    viewerRole: reqUser ? reqUser.role : null,
  };
}

export function achievementsView(db, date) {
  const children = listChildren(db, { activeOnly: true }).map((c) => {
    const stats = childStats(db, c.id, date);
    return {
      userId: c.id, name: c.name, color: c.color, avatar: c.avatar,
      totalCount: stats.totalCount, streak: stats.streak, achievements: stats.achievements,
    };
  });
  return { children };
}

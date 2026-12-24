import { getSetting } from './db.js';
import { getClosedMonth, listChildren, allBalances, openMonthSummary } from './ledger.js';
import { childStats, vacationInfo } from './stats.js';
import { monthOf, weekStartMonday, weekSunday, zonedNow } from './util.js';
import { parseSubtasks } from './routes/tasks.js';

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

  const allActive = db
    .prepare('SELECT id, name, icon, rate_cents, active, sort_order, deleted_at, frequency, subtasks, special_date FROM tasks ORDER BY sort_order, id')
    .all()
    .filter((t) => !t.deleted_at && t.active);

  const mapTask = (t) => ({
    id: t.id,
    name: t.name,
    icon: t.icon,
    rateCents: t.rate_cents,
    active: true,
    deleted: false,
    frequency: t.frequency || 'daily',
    subtasks: parseSubtasks(t.subtasks),
    specialDate: t.special_date || null,
  });

  // Las tareas especiales se muestran en Hoy si son de ese día o no tienen fecha concreta.
  const tasks = allActive
    .filter((t) => t.frequency !== 'weekly')
    .filter((t) => t.frequency !== 'special' || !t.special_date || t.special_date === date)
    .map(mapTask);

  const weeklyTasks = allActive.filter((t) => t.frequency === 'weekly').map(mapTask);
  const weekStart = weekStartMonday(date);
  const sundayDate = weekSunday(weekStart);
  const sundayYM = monthOf(sundayDate);
  const weeklyMonthClosed = !!getClosedMonth(db, sundayYM.year, sundayYM.month);

  const todayEntries = db
    .prepare('SELECT user_id, task_id, count, rate_cents, note FROM entries WHERE date = ?')
    .all(date);
  const byChild = new Map();
  for (const e of todayEntries) {
    if (!byChild.has(e.user_id)) byChild.set(e.user_id, []);
    byChild.get(e.user_id).push(e);
  }

  const subtaskRows = db
    .prepare('SELECT user_id, task_id, subtasks_done FROM entry_subtasks WHERE date = ?')
    .all(date);
  const subByChild = new Map();
  for (const r of subtaskRows) {
    if (!subByChild.has(r.user_id)) subByChild.set(r.user_id, {});
    subByChild.get(r.user_id)[r.task_id] = parseSubtasks(r.subtasks_done);
  }

  const weeklyRows = db
    .prepare('SELECT user_id, task_id, status FROM weekly_reviews WHERE week_start = ?')
    .all(weekStart);
  const weeklyByChild = new Map();
  for (const r of weeklyRows) {
    if (!weeklyByChild.has(r.user_id)) weeklyByChild.set(r.user_id, {});
    weeklyByChild.get(r.user_id)[r.task_id] = r.status;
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
      counts, notes,
      subtasksDone: subByChild.get(c.id) || {},
      weeklyStatus: weeklyByChild.get(c.id) || {},
      totalCents, totalCount,
      streak: stats.streak,
      monthCents: monthTotals.get(c.id) || 0,
      balanceCents: bal ? bal.balance : 0,
      totalHistorical: stats.totalCount,
    };
  });

  const unreadCheers = reqUser
    ? db
        .prepare(
          `SELECT c.id, c.from_user_id AS fromUserId, u.name AS fromName, u.avatar AS fromAvatar,
                  c.to_user_id AS toUserId, c.emoji, c.label, c.created_at AS createdAt, c.seen_at AS seenAt
           FROM cheers c JOIN users u ON u.id = c.from_user_id
           WHERE c.to_user_id = ? AND c.seen_at IS NULL
           ORDER BY c.id DESC LIMIT 10`,
        )
        .all(reqUser.id)
    : [];

  return {
    date,
    today: now.date,
    timezone: tz,
    monthClosed: !!closedRow,
    weekStart,
    sundayDate,
    weeklyMonthClosed,
    vacation: vacationInfo(db, date),
    tasks,
    weeklyTasks,
    children,
    unreadCheers,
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

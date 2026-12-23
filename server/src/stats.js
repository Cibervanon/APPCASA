import { getSetting } from './db.js';
import { addDays, isDateStr } from './util.js';
import { allBalances } from './ledger.js';

export function vacationRange(db) {
  const from = getSetting(db, 'vacation_from', '') || '';
  const to = getSetting(db, 'vacation_to', '') || '';
  if (!isDateStr(from) || !isDateStr(to) || from > to) return null;
  return { from, to };
}

export function vacationInfo(db, date) {
  const range = vacationRange(db);
  if (!range) return { from: '', to: '', active: false };
  return { ...range, active: date >= range.from && date <= range.to };
}

export function vacationSet(db) {
  const range = vacationRange(db);
  const set = new Set();
  if (!range) return set;
  let day = range.from;
  for (let i = 0; i < 400 && day <= range.to; i++) {
    set.add(day);
    day = addDays(day, 1);
  }
  return set;
}

export function entryDates(db, userId) {
  const map = new Map();
  for (const r of db.prepare('SELECT date, SUM(count) AS total FROM entries WHERE user_id = ? GROUP BY date').all(userId)) {
    map.set(r.date, Number(r.total) || 0);
  }
  return map;
}

// Racha actual (no se rompe hasta que acaba el día) y mejor racha histórica.
// Los días de vacaciones no rompen la racha.
export function computeStreaks(datesMap, vacation, today) {
  let current = 0;
  let cursor = today;
  if (!datesMap.has(cursor) && !vacation.has(cursor)) cursor = addDays(today, -1);
  for (let i = 0; i < 3660; i++) {
    if (vacation.has(cursor)) { cursor = addDays(cursor, -1); continue; }
    if (datesMap.has(cursor)) { current++; cursor = addDays(cursor, -1); } else break;
  }

  let best = 0;
  const keys = [...datesMap.keys()].sort();
  if (keys.length) {
    let day = keys[0];
    const last = keys[keys.length - 1];
    let run = 0;
    for (let i = 0; i < 3660 && day <= last; i++) {
      if (vacation.has(day)) {
        // día de vacaciones: ni suma ni rompe
      } else if (datesMap.has(day)) {
        run++;
        if (run > best) best = run;
      } else {
        run = 0;
      }
      day = addDays(day, 1);
    }
  }
  return { current, best: Math.max(best, current) };
}

export function childStats(db, childId, today) {
  const dates = entryDates(db, childId);
  const vac = vacationSet(db);
  const streak = computeStreaks(dates, vac, today);
  const totalCount = [...dates.values()].reduce((a, b) => a + b, 0);
  const maxDayCount = Math.max(0, ...dates.values());

  // ¿Algún día completó todas las tareas activas?
  const activeTasks = db.prepare('SELECT id FROM tasks WHERE active = 1 AND deleted_at IS NULL').all().map((t) => t.id);
  const perDay = new Map();
  for (const r of db.prepare('SELECT date, task_id, count FROM entries WHERE user_id = ?').all(childId)) {
    if (!perDay.has(r.date)) perDay.set(r.date, new Map());
    perDay.get(r.date).set(r.task_id, r.count);
  }
  let fullDay = false;
  if (activeTasks.length) {
    for (const dayMap of perDay.values()) {
      if (activeTasks.every((id) => (dayMap.get(id) || 0) >= 1)) { fullDay = true; break; }
    }
  }

  // Mejor mes por número de tareas.
  const perMonth = new Map();
  for (const [date, count] of dates) {
    const ym = date.slice(0, 7);
    perMonth.set(ym, (perMonth.get(ym) || 0) + count);
  }
  const bestMonth = Math.max(0, ...perMonth.values());

  const balances = allBalances(db);
  const balance = balances.get(childId)?.balance || 0;
  const goals = db.prepare('SELECT target_cents FROM goals WHERE user_id = ?').all(childId);
  const goalDone = goals.some((g) => balance >= g.target_cents);

  const streakAch = (id, name, target) => ({
    id, name, desc: `${target} días seguidos marcando alguna tarea.`, icon: '🔥',
    earned: streak.best >= target, current: Math.min(streak.best, target), target, unit: 'días',
  });
  const countAch = (id, name, target) => ({
    id, name, desc: `Acumula ${target} tareas completadas.`, icon: '✅',
    earned: totalCount >= target, current: Math.min(totalCount, target), target, unit: 'tareas',
  });

  const achievements = [
    { id: 'primera', name: 'Primera tarea', desc: 'Marca tu primera tarea completada.', icon: '🌟', earned: totalCount >= 1, current: Math.min(totalCount, 1), target: 1, unit: 'tareas' },
    { id: 'doble', name: 'Doble esfuerzo', desc: 'Marca una tarea dos veces en un mismo día.', icon: '💪', earned: maxDayCount >= 2, current: Math.min(maxDayCount, 2), target: 2, unit: 'veces en un día' },
    { id: 'dia_redondo', name: 'Día redondo', desc: 'Completa todas las tareas activas en un mismo día.', icon: '🏡', earned: fullDay, current: fullDay ? 1 : 0, target: 1, unit: 'día' },
    streakAch('racha3', 'Racha de 3 días', 3),
    streakAch('racha7', 'Racha de 7 días', 7),
    streakAch('racha30', 'Racha de 30 días', 30),
    countAch('tareas10', '10 tareas', 10),
    countAch('tareas50', '50 tareas', 50),
    countAch('tareas100', '100 tareas', 100),
    countAch('tareas250', '250 tareas', 250),
    { id: 'mes30', name: 'Mes de 30', desc: 'Completa 30 tareas o más en un mismo mes.', icon: '📅', earned: bestMonth >= 30, current: Math.min(bestMonth, 30), target: 30, unit: 'tareas en un mes' },
    { id: 'meta', name: 'Meta cumplida', desc: 'Consigue el dinero para una de tus metas.', icon: '🏆', earned: goalDone, current: goalDone ? 1 : 0, target: 1, unit: 'meta' },
  ];

  return { streak, totalCount, bestMonth, achievements };
}

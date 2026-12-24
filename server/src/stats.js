import { getSetting } from './db.js';
import { addDays, isDateStr, weekdayOf } from './util.js';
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

  // ¿Cuántos días completó todas las tareas diarias activas?
  const activeDailyTasks = db
    .prepare("SELECT id FROM tasks WHERE active = 1 AND deleted_at IS NULL AND (frequency IS NULL OR frequency = 'daily')")
    .all()
    .map((t) => t.id);
  const perDay = new Map();
  for (const r of db.prepare('SELECT date, task_id, count FROM entries WHERE user_id = ?').all(childId)) {
    if (!perDay.has(r.date)) perDay.set(r.date, new Map());
    perDay.get(r.date).set(r.task_id, r.count);
  }
  let fullDays = 0;
  let doubleDays = 0;
  let maxDistinctDay = 0;
  for (const [d, dayMap] of perDay.entries()) {
    if (activeDailyTasks.length && activeDailyTasks.every((id) => (dayMap.get(id) || 0) >= 1)) fullDays++;
    if ((dates.get(d) || 0) >= 2) doubleDays++;
    if (dayMap.size > maxDistinctDay) maxDistinctDay = dayMap.size;
  }

  // Finde completo: sábado y el domingo siguiente con alguna marca.
  let weekendDone = false;
  for (const d of dates.keys()) {
    if (weekdayOf(d) === 6 && dates.has(addDays(d, 1))) { weekendDone = true; break; }
  }

  // Mejor semana móvil de 7 días.
  let bestWeek = 0;
  const sortedDates = [...dates.keys()].sort();
  let left = 0;
  let winSum = 0;
  for (let right = 0; right < sortedDates.length; right++) {
    winSum += dates.get(sortedDates[right]) || 0;
    while (left <= right && sortedDates[right] > addDays(sortedDates[left], 6)) {
      winSum -= dates.get(sortedDates[left]) || 0;
      left++;
    }
    if (winSum > bestWeek) bestWeek = winSum;
  }

  // Mejor mes por número de tareas y por días activos.
  const perMonth = new Map();
  const daysPerMonth = new Map();
  for (const [date, count] of dates) {
    const ym = date.slice(0, 7);
    perMonth.set(ym, (perMonth.get(ym) || 0) + count);
    if (!daysPerMonth.has(ym)) daysPerMonth.set(ym, new Set());
    daysPerMonth.get(ym).add(date);
  }
  const bestMonth = Math.max(0, ...perMonth.values());
  const bestActiveDaysMonth = Math.max(0, ...[...daysPerMonth.values()].map((s) => s.size));

  const balances = allBalances(db);
  const balance = balances.get(childId)?.balance || 0;
  const goals = db.prepare('SELECT target_cents FROM goals WHERE user_id = ?').all(childId);
  const goalsDoneCount = goals.filter((g) => balance >= g.target_cents).length;
  const bigGoalDone = goals.some((g) => g.target_cents >= 10000 && balance >= g.target_cents);

  const weeklyDoneCount = db
    .prepare("SELECT COUNT(*) AS c FROM weekly_reviews WHERE user_id = ? AND status = 'done'")
    .get(childId).c;

  const streakAch = (id, name, target, icon = '🔥') => ({
    id, name, desc: `${target} días seguidos marcando alguna tarea.`, icon,
    earned: streak.best >= target, current: Math.min(streak.best, target), target, unit: 'días',
  });
  const countAch = (id, name, target, icon = '✅') => ({
    id, name, desc: `Acumula ${target} tareas completadas.`, icon,
    earned: totalCount >= target, current: Math.min(totalCount, target), target, unit: 'tareas',
  });

  const baseAchievements = [
    { id: 'primera', name: 'Primera tarea', desc: 'Marca tu primera tarea completada.', icon: '🌟', earned: totalCount >= 1, current: Math.min(totalCount, 1), target: 1, unit: 'tareas' },
    { id: 'doble', name: 'Doble esfuerzo', desc: 'Marca tareas dos veces en un mismo día.', icon: '💪', earned: maxDayCount >= 2, current: Math.min(maxDayCount, 2), target: 2, unit: 'veces en un día' },
    { id: 'doble5', name: 'Doble esfuerzo ×5', desc: 'Dos o más tareas en 5 días distintos.', icon: '⚡', earned: doubleDays >= 5, current: Math.min(doubleDays, 5), target: 5, unit: 'días' },
    { id: 'multitarea', name: 'Multitarea', desc: 'Completa 3 tareas distintas el mismo día.', icon: '🎯', earned: maxDistinctDay >= 3, current: Math.min(maxDistinctDay, 3), target: 3, unit: 'tareas' },
    { id: 'gran_dia', name: 'Gran día', desc: 'Marca 5 tareas o más en un solo día.', icon: '🚀', earned: maxDayCount >= 5, current: Math.min(maxDayCount, 5), target: 5, unit: 'en un día' },
    { id: 'dia_redondo', name: 'Día redondo', desc: 'Completa todas las tareas diarias en un día.', icon: '🏡', earned: fullDays >= 1, current: Math.min(fullDays, 1), target: 1, unit: 'día' },
    { id: 'dia_redondo5', name: 'Día redondo ×5', desc: 'Completa todas las tareas diarias en 5 días.', icon: '🌈', earned: fullDays >= 5, current: Math.min(fullDays, 5), target: 5, unit: 'días' },
    { id: 'dia_redondo10', name: 'Día redondo ×10', desc: 'Completa todas las tareas diarias en 10 días.', icon: '🧹', earned: fullDays >= 10, current: Math.min(fullDays, 10), target: 10, unit: 'días' },
    { id: 'finde', name: 'Finde completo', desc: 'Marca alguna tarea el sábado y el domingo.', icon: '🎉', earned: weekendDone, current: weekendDone ? 1 : 0, target: 1, unit: 'finde' },
    { id: 'semana_fuerte', name: 'Semana fuerte', desc: 'Suma 15 tareas en 7 días seguidos.', icon: '💥', earned: bestWeek >= 15, current: Math.min(bestWeek, 15), target: 15, unit: 'tareas' },
    { id: 'semanal1', name: 'Primera semanal', desc: 'Cumple tu primera tarea semanal.', icon: '📋', earned: weeklyDoneCount >= 1, current: Math.min(weeklyDoneCount, 1), target: 1, unit: 'semanal' },
    { id: 'semanal4', name: 'Constancia semanal', desc: 'Cumple 4 tareas semanales.', icon: '🗓️', earned: weeklyDoneCount >= 4, current: Math.min(weeklyDoneCount, 4), target: 4, unit: 'semanales' },
    streakAch('racha3', 'Racha de 3 días', 3),
    streakAch('racha7', 'Racha de 7 días', 7),
    streakAch('racha14', 'Racha de 14 días', 14),
    streakAch('racha30', 'Racha de 30 días', 30),
    streakAch('racha60', 'Racha de 60 días', 60),
    streakAch('racha100', 'Racha de 100 días', 100, '💯'),
    streakAch('racha365', 'Racha de 365 días', 365, '👑'),
    countAch('tareas10', '10 tareas', 10),
    countAch('tareas50', '50 tareas', 50),
    countAch('tareas100', '100 tareas', 100),
    countAch('tareas250', '250 tareas', 250),
    countAch('tareas500', '500 tareas', 500, '🧱'),
    countAch('tareas1000', '1.000 tareas', 1000, '🏗️'),
    { id: 'mes_activo', name: 'Mes activo', desc: 'Marca tareas 20 días distintos en un mes.', icon: '📆', earned: bestActiveDaysMonth >= 20, current: Math.min(bestActiveDaysMonth, 20), target: 20, unit: 'días' },
    { id: 'mes30', name: 'Mes de 30', desc: 'Completa 30 tareas o más en un mismo mes.', icon: '📅', earned: bestMonth >= 30, current: Math.min(bestMonth, 30), target: 30, unit: 'tareas en un mes' },
    { id: 'meta', name: 'Meta cumplida', desc: 'Consigue el dinero para una de tus metas.', icon: '🏆', earned: goalsDoneCount >= 1, current: Math.min(goalsDoneCount, 1), target: 1, unit: 'meta' },
    { id: 'ahorrador', name: 'Ahorrador/a', desc: 'Alcanza 3 metas de ahorro.', icon: '🐖', earned: goalsDoneCount >= 3, current: Math.min(goalsDoneCount, 3), target: 3, unit: 'metas' },
    { id: 'meta_grande', name: 'Meta grande', desc: 'Completa una meta de 100 € o más.', icon: '💰', earned: bigGoalDone, current: bigGoalDone ? 1 : 0, target: 1, unit: 'meta' },
  ];

  const earnedCount = baseAchievements.filter((a) => a.earned).length;
  const achievements = [
    ...baseAchievements,
    { id: 'coleccionista', name: 'Coleccionista', desc: 'Desbloquea 10 logros distintos.', icon: '🎖️', earned: earnedCount >= 10, current: Math.min(earnedCount, 10), target: 10, unit: 'logros' },
    { id: 'leyenda', name: 'Leyenda de casa', desc: 'Desbloquea 25 logros distintos.', icon: '👑', earned: earnedCount >= 25, current: Math.min(earnedCount, 25), target: 25, unit: 'logros' },
  ];

  return { streak, totalCount, bestMonth, achievements };
}

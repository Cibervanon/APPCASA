const pad2 = (n) => String(n).padStart(2, '0');

export function isDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function monthOf(dateStr) {
  return { year: Number(dateStr.slice(0, 4)), month: Number(dateStr.slice(5, 7)) };
}

export function dateStr(y, m, d) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function utcMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function weekdayOf(dateStr) {
  return new Date(utcMs(dateStr)).getUTCDay();
}

export function addDays(dateStr, n) {
  const dt = new Date(utcMs(dateStr) + n * 86400000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function diffDays(a, b) {
  return Math.round((utcMs(a) - utcMs(b)) / 86400000);
}

// Lunes de la semana de una fecha (semana lunes-domingo).
export function weekStartMonday(dateStr) {
  const wd = weekdayOf(dateStr); // 0=dom, 1=lun ... 6=sáb
  const offset = wd === 0 ? -6 : 1 - wd;
  return addDays(dateStr, offset);
}

// Domingo (final de semana) correspondiente a un lunes dado.
export function weekSunday(weekStart) {
  return addDays(weekStart, 6);
}

export function euros(cents) {
  return (cents / 100).toFixed(2).replace('.', ',');
}

const eurFmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export function fmtEur(cents) {
  return eurFmt.format(cents / 100);
}

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function monthNameEs(month, capitalized = false) {
  const name = MONTHS_ES[month - 1] || '';
  return capitalized ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

// Fecha y hora actuales en una zona horaria concreta (por defecto Europe/Madrid).
export function zonedNow(tz = 'Europe/Madrid', now = new Date()) {
  let fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  } catch {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  }
  const parts = {};
  for (const p of fmt.formatToParts(now)) parts[p.type] = p.value;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    time: `${parts.hour}:${parts.minute}`,
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: weekdayOf(date),
  };
}

export function nowIso() {
  return new Date().toISOString();
}

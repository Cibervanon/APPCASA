import express from 'express';
import { requireAuth } from '../auth.js';
import { monthView } from '../ledger.js';
import { getSetting } from '../db.js';
import { getTimezone } from '../views.js';
import { euros, monthNameEs, zonedNow } from '../util.js';
import { parseYearMonth } from './months.js';

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function cell(value) {
  const s = String(value ?? '');
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const line = (cells) => cells.map(cell).join(';');

// Genera el CSV mensual (separador «;» y BOM UTF-8 para que Excel en español lo abra bien).
export function buildCsv(db, year, month) {
  const view = monthView(db, year, month, { isAdmin: false, now: zonedNow(getTimezone(db)) });
  const family = getSetting(db, 'family_name', 'Nuestra casa');
  const tasks = view.tasks.filter(
    (t) => !t.deleted || view.children.some((c) => c.rows.some((r) => r.taskId === t.id && r.count > 0)),
  );
  const out = [];
  out.push(line(['Control mensual de tareas y propina', `${monthNameEs(month, true)} ${year}`]));
  out.push(line(['Familia', family]));
  out.push(line(['Estado', view.status === 'closed' ? `Cerrado${view.closedBy ? ` por ${view.closedBy}` : ''}` : 'Abierto']));
  out.push('');
  out.push('RESUMEN DEL MES');
  out.push(line(['Persona', 'Tarea', 'Nº de veces', 'Tarifa (EUR)', 'Propina (EUR)']));
  for (const c of view.children) {
    for (const r of c.rows) {
      out.push(line([c.name, r.name, r.count, r.rateCents === null ? '' : euros(r.rateCents), euros(r.amountCents)]));
    }
    out.push(line([c.name, 'TOTAL', c.totalCount, '', euros(c.totalCents)]));
  }
  out.push('');
  out.push('REGISTRO DIARIO');
  const header = ['Fecha', 'Día'];
  for (const c of view.children) {
    for (const t of tasks) header.push(`${c.name} - ${t.name}`);
  }
  out.push(line(header));
  for (const d of view.days) {
    const [y, m, dd] = d.date.split('-');
    const row = [`${dd}/${m}/${y}`, WEEKDAYS[d.weekday]];
    for (const c of view.children) {
      for (const t of tasks) {
        const count = d.byChild[c.userId]?.counts?.[t.id] || 0;
        row.push(count > 0 ? count : '');
      }
    }
    out.push(line(row));
  }
  return `\ufeff${out.join('\r\n')}\r\n`;
}

export function exportRoutes(db) {
  const router = express.Router();

  router.get('/export/csv', requireAuth, (req, res) => {
    const { year, month } = parseYearMonth(req.query);
    const csv = buildCsv(db, year, month);
    const name = `propinas-${year}-${String(month).padStart(2, '0')}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });

  return router;
}

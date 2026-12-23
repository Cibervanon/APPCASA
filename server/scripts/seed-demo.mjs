// Crea una base de datos de demostración con una familia, tareas, registros de dos meses,
// pagos, ajustes y metas. Sirve para probar la app o regenerar las capturas del README.
// Uso: npm run demo   (después: DATA_DIR=data-demo npm start)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, setSetting } from '../src/db.js';
import { hashSecret } from '../src/auth.js';
import { openMonthSummary } from '../src/ledger.js';
import { logAudit } from '../src/audit.js';
import { addDays, dateStr, daysInMonth, nowIso } from '../src/util.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'data-demo'));
fs.rmSync(dataDir, { recursive: true, force: true });
const db = openDb(dataDir);

const now = nowIso();
const insertUser = db.prepare(
  'INSERT INTO users (name, role, color, avatar, pin_hash, password_hash, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
);
const mama = Number(insertUser.run('Mamá', 'admin', '#0A84FF', '👩', null, hashSecret('demo1234'), now).lastInsertRowid);
const papa = Number(insertUser.run('Papá', 'admin', '#34C759', '👨', null, hashSecret('demo1234'), now).lastInsertRowid);
const francisco = Number(insertUser.run('Francisco', 'child', '#0A84FF', '👦', hashSecret('1234'), null, now).lastInsertRowid);
const maria = Number(insertUser.run('María', 'child', '#FF375F', '👧', hashSecret('1234'), null, now).lastInsertRowid);

const insertTask = db.prepare('INSERT INTO tasks (name, icon, rate_cents, active, sort_order, created_at) VALUES (?, ?, ?, 1, ?, ?)');
const lavadora = Number(insertTask.run('Lavadora', '🧺', 400, 1, now).lastInsertRowid);
const lavavajillas = Number(insertTask.run('Lavavajillas', '🍽️', 300, 2, now).lastInsertRowid);
const suelo = Number(insertTask.run('Limpieza del suelo', '🧹', 400, 3, now).lastInsertRowid);

const insertEntry = db.prepare(
  'INSERT INTO entries (user_id, task_id, date, count, rate_cents, note, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
);

function addEntry(userId, taskId, date, count, rate, note = '', by = mama) {
  insertEntry.run(userId, taskId, date, count, rate, note, by, `${date}T18:30:00.000Z`, `${date}T18:30:00.000Z`);
}

// Patrón fijo y realista: Francisco colabora casi a diario; María también, con algún día flojo.
function seedMonth(year, month, upToDay) {
  const last = Math.min(upToDay, daysInMonth(year, month));
  for (let d = 1; d <= last; d++) {
    const date = dateStr(year, month, d);
    // Francisco
    if (d % 2 === 1) addEntry(francisco, lavadora, date, d % 6 === 1 ? 2 : 1, 400, d === 9 ? 'Sábanas y toallas' : '');
    if (d % 3 !== 0) addEntry(francisco, lavavajillas, date, d % 5 === 0 ? 2 : 1, 300);
    if (d % 2 === 0) addEntry(francisco, suelo, date, 1, 400);
    // María
    if (d % 3 === 0) addEntry(maria, lavadora, date, 1, 400);
    if (d % 2 === 0) addEntry(maria, lavavajillas, date, d % 8 === 0 ? 2 : 1, 300);
    if (d % 2 === 1) addEntry(maria, suelo, date, 1, 400, d === 17 ? 'También el pasillo' : '');
      else if (d % 4 === 0) addEntry(maria, suelo, date, 1, 400);
  }
}

// Noviembre de 2026 (mes cerrado) y diciembre de 2026 hasta el día 23 (mes abierto).
seedMonth(2026, 11, 30);
seedMonth(2026, 12, 23);

// Cerrar noviembre con su foto.
const nov = openMonthSummary(db, 2026, 11);
db.prepare("INSERT INTO months (year, month, status, snapshot, closed_at, closed_by) VALUES (2026, 11, 'closed', ?, ?, ?)")
  .run(JSON.stringify({ children: nov.children }), '2026-12-01T09:10:00.000Z', mama);

// Pagos, ajustes y metas.
db.prepare('INSERT INTO payments (user_id, amount_cents, date, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(francisco, 1500, '2026-12-08', 'Efectivo', mama, '2026-12-08T19:00:00.000Z');
db.prepare('INSERT INTO payments (user_id, amount_cents, date, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(maria, 1000, '2026-12-08', 'Bizum', papa, '2026-12-08T19:05:00.000Z');
db.prepare('INSERT INTO payments (user_id, amount_cents, date, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(francisco, 500, '2026-12-20', 'Efectivo', papa, '2026-12-20T20:00:00.000Z');
db.prepare('INSERT INTO adjustments (user_id, amount_cents, reason, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(francisco, 200, 'Bono por ayudar con la compra', '2026-12-12', mama, '2026-12-12T13:00:00.000Z');
db.prepare('INSERT INTO adjustments (user_id, amount_cents, reason, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(maria, 300, 'Bono por cuidar del perro', '2026-12-15', papa, '2026-12-15T18:00:00.000Z');
db.prepare('INSERT INTO goals (user_id, name, icon, target_cents, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(francisco, 'Bici de montaña', '🚲', 50000, '2026-12-02T10:00:00.000Z');
db.prepare('INSERT INTO goals (user_id, name, icon, target_cents, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(maria, 'Auriculares nuevos', '🎧', 40000, '2026-12-03T10:00:00.000Z');
db.prepare('INSERT INTO goals (user_id, name, icon, target_cents, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(francisco, 'Balón de fútbol', '⚽', 2000, '2026-12-05T10:00:00.000Z');

setSetting(db, 'family_name', 'Nuestra casa');
setSetting(db, 'timezone', 'Europe/Madrid');
setSetting(db, 'reminder_time', '20:00');
setSetting(db, 'reminders_enabled', '1');
setSetting(db, 'backups_enabled', '1');
setSetting(db, 'setup_done', '1');

logAudit(db, mama, 'family.create', 'family', null, 'Creó la familia «Nuestra casa» con Mamá y Papá');
logAudit(db, mama, 'entry.add', 'entry', lavadora, 'Francisco: 🧺 Lavadora ×2 (2026-12-21)');
logAudit(db, papa, 'payment.create', 'payment', 3, 'Registró un pago de 5,00 € a Francisco');
logAudit(db, mama, 'month.close', 'month', '2026-11', 'Cerró noviembre de 2026');

const summary = openMonthSummary(db, 2026, 12);
console.log(`Base de datos de demostración creada en ${dataDir}`);
console.log('Cuentas: Mamá y Papá (contraseña demo1234) · Francisco y María (PIN 1234)');
for (const c of summary.children) console.log(`  ${c.name}: ${c.totalCount} veces, ${(c.totalCents / 100).toFixed(2)} € en diciembre`);
const anyDay = dateStr(2026, 12, 1);
console.log(`Ejemplo de racha: ${addDays(anyDay, 22)}`);
db.close();

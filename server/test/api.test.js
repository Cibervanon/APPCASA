import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { zonedNow } from '../src/util.js';

// Prueba de integración: arranca el servidor real sobre una base de datos temporal.
async function makeServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'appcasa-test-'));
  const db = openDb(dataDir);
  const cfg = { port: 0, host: '127.0.0.1', dataDir, webDir: path.join(dataDir, 'noweb'), version: { version: '1.0.0-test', buildId: 'test' } };
  const app = createApp({ db, cfg });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const cookies = new Map();

  async function call(method, url, body, { as } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const cookie = cookies.get(as || 'default');
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookies.set(as || 'default', setCookie.split(';')[0]);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  return { db, dataDir, server, call, close: () => { server.closeAllConnections?.(); server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

const today = zonedNow('Europe/Madrid').date;
const [Y, M] = today.split('-').map(Number);
const otherDate = `${Y}-${String(M).padStart(2, '0')}-01`;

async function setupFamily(s) {
  const res = await s.call('POST', '/api/auth/setup', {
    familyName: 'Familia Prueba',
    admins: [
      { name: 'Madre', password: 'secreto123', color: '#0A84FF', avatar: '👩' },
      { name: 'Padre', password: 'secreto456', color: '#34C759', avatar: '👨' },
    ],
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.user;
}

test('configuración inicial, tareas por defecto y permisos', async () => {
  const s = await makeServer();
  try {
    const status = await s.call('GET', '/api/auth/status');
    assert.equal(status.data.setupDone, false);

    const admin = await setupFamily(s);
    assert.equal(admin.role, 'admin');

    const again = await s.call('POST', '/api/auth/setup', { familyName: 'X', admins: [] });
    assert.equal(again.status, 409);

    const tasks = await s.call('GET', '/api/tasks');
    assert.deepEqual(tasks.data.map((t) => [t.name, t.rateCents]), [['Lavadora', 400], ['Lavavajillas', 300], ['Limpieza del suelo', 400]]);

    // Crear hija y entrar como ella en otra sesión.
    const child = await s.call('POST', '/api/users', { name: 'María', role: 'child', pin: '1234', color: '#FF375F', avatar: '👧' });
    assert.equal(child.status, 201, JSON.stringify(child.data));
    const accounts = await s.call('GET', '/api/auth/accounts');
    assert.ok(accounts.data.some((a) => a.id === child.data.id && a.role === 'child'));

    const badPin = await s.call('POST', '/api/auth/login', { userId: child.data.id, secret: '9999' }, { as: 'kid' });
    assert.equal(badPin.status, 401);
    const login = await s.call('POST', '/api/auth/login', { userId: child.data.id, secret: '1234' }, { as: 'kid' });
    assert.equal(login.status, 200);

    // Una hija no puede administrar tareas ni usuarios ni marcar para otro.
    assert.equal((await s.call('GET', '/api/users', undefined, { as: 'kid' })).status, 403);
    assert.equal((await s.call('POST', '/api/tasks', { name: 'X', rateCents: 100 }, { as: 'kid' })).status, 403);
    const otherUser = await s.call('POST', '/api/entries/increment', { opId: 'op-foreign-1', taskId: tasks.data[0].id, date: today, delta: 1, userId: 999 }, { as: 'kid' });
    assert.equal(otherUser.status, 403);

    // La hija marca su tarea de hoy y suma dos veces.
    const t0 = tasks.data[0];
    const r1 = await s.call('POST', '/api/entries/increment', { opId: 'op-kid-0001', taskId: t0.id, date: today, delta: 1 }, { as: 'kid' });
    assert.equal(r1.status, 200, JSON.stringify(r1.data));
    assert.equal(r1.data.count, 1);
    const r2 = await s.call('POST', '/api/entries/increment', { opId: 'op-kid-0002', taskId: t0.id, date: today, delta: 1 }, { as: 'kid' });
    assert.equal(r2.data.count, 2);
    // Reenviar la misma operación (reintento sin conexión) no duplica.
    const r2b = await s.call('POST', '/api/entries/increment', { opId: 'op-kid-0002', taskId: t0.id, date: today, delta: 1 }, { as: 'kid' });
    assert.equal(r2b.data.count, 2);
    assert.equal(r2b.data.duplicate, true);
    const r3 = await s.call('POST', '/api/entries/increment', { opId: 'op-kid-0003', taskId: t0.id, date: today, delta: -1 }, { as: 'kid' });
    assert.equal(r3.data.count, 1);

    const home = await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' });
    assert.equal(home.status, 200);
    const cell = home.data.children.find((c) => c.id === child.data.id);
    assert.equal(cell.totalCents, 400);
    assert.equal(cell.totalCount, 1);
    assert.equal(home.data.tasks.length, 3);

    // El administrador puede marcar por la hija y editar el día.
    const r4 = await s.call('POST', '/api/entries/increment', { opId: 'op-admin-0001', taskId: t0.id, date: today, delta: 1, userId: child.data.id });
    assert.equal(r4.data.count, 2);
    const day = await s.call('PUT', '/api/entries/day', {
      userId: child.data.id, date: today,
      counts: { [t0.id]: 3, [tasks.data[1].id]: 1 },
      notes: { [t0.id]: 'Dos lavadoras y una extra' },
    });
    assert.equal(day.status, 200, JSON.stringify(day.data));
    const month = await s.call('GET', `/api/month?year=${Y}&month=${M}`);
    const row = month.data.children.find((c) => c.userId === child.data.id);
    const lav = row.rows.find((r) => r.name === 'Lavadora');
    assert.equal(lav.count, 3);
    assert.equal(lav.amountCents, 1200);
    assert.equal(row.totalCents, 1200 + 300);

    // La hija no puede editar días ni cerrar el mes.
    assert.equal((await s.call('PUT', '/api/entries/day', { userId: child.data.id, date: today, counts: {} }, { as: 'kid' })).status, 403);
    assert.equal((await s.call('POST', '/api/month/close', { year: Y, month: M }, { as: 'kid' })).status, 403);
  } finally {
    s.close();
  }
});

test('tarifas, cierre de mes, pagos, ajustes, metas y exportación', async () => {
  const s = await makeServer();
  try {
    await setupFamily(s);
    const child = (await s.call('POST', '/api/users', { name: 'Francisco', role: 'child', pin: '4321', color: '#0A84FF', avatar: '👦' })).data;
    const tasks = (await s.call('GET', '/api/tasks')).data;
    const [lavadora, lavavajillas] = tasks;

    // Usamos el día 1 del mes actual para que los cálculos sean estables.
    const d = otherDate;
    const e1 = await s.call('POST', '/api/entries/increment', { opId: 'op-f-0001', taskId: lavadora.id, date: d, delta: 1, userId: child.id });
    assert.equal(e1.status, 200, JSON.stringify(e1.data));
    const e2 = await s.call('POST', '/api/entries/increment', { opId: 'op-f-0002', taskId: lavadora.id, date: d, delta: 1, userId: child.id });
    assert.equal(e2.data.count, 2, JSON.stringify(e2.data));
    await s.call('POST', '/api/entries/increment', { opId: 'op-f-0003', taskId: lavavajillas.id, date: d, delta: 1, userId: child.id });

    // Cambiar la tarifa de la lavadora a 4,50 € y aplicarla al mes abierto.
    const upd = await s.call('PATCH', `/api/tasks/${lavadora.id}`, { rateCents: 450 });
    assert.equal(upd.status, 200, JSON.stringify(upd.data));
    assert.ok(upd.data.updatedEntries >= 1, JSON.stringify(upd.data));
    let month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    let row = month.children.find((c) => c.userId === child.id);
    let lav = row.rows.find((r) => r.taskId === lavadora.id);
    assert.equal(lav.rateCents, 450);
    assert.equal(lav.amountCents, 900);
    assert.equal(row.totalCents, 900 + 300);

    // Cerrar el mes guarda una foto: cambiar la tarifa después no altera el mes cerrado.
    const closed = await s.call('POST', '/api/month/close', { year: Y, month: M });
    assert.equal(closed.status, 200, JSON.stringify(closed.data));
    assert.equal(closed.data.status, 'closed');
    await s.call('PATCH', `/api/tasks/${lavadora.id}`, { rateCents: 500 });
    month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    row = month.children.find((c) => c.userId === child.id);
    assert.equal(row.rows.find((r) => r.taskId === lavadora.id).amountCents, 900);

    // Marcar en un mes cerrado falla.
    const blocked = await s.call('POST', '/api/entries/increment', { opId: 'op-closed-1', taskId: lavadora.id, date: d, delta: 1, userId: child.id });
    assert.equal(blocked.status, 409);

    // Reabrir: al cambiar la tarifa con el mes abierto, se aplica a los registros (2 × 5,50 € = 11 €).
    const reopened = await s.call('POST', '/api/month/reopen', { year: Y, month: M });
    assert.equal(reopened.data.status, 'open');
    await s.call('PATCH', `/api/tasks/${lavadora.id}`, { rateCents: 550 });
    month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    row = month.children.find((c) => c.userId === child.id);
    assert.equal(row.rows.find((r) => r.taskId === lavadora.id).amountCents, 1100);
    // Cambiar sin aplicar: los registros conservan su tarifa.
    await s.call('PATCH', `/api/tasks/${lavadora.id}`, { rateCents: 600, applyToOpenMonths: false });
    month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    row = month.children.find((c) => c.userId === child.id);
    assert.equal(row.rows.find((r) => r.taskId === lavadora.id).amountCents, 1100);
    // Volver a 5 € aplicándolo al mes abierto: 2 × 5 € = 10 €.
    await s.call('PATCH', `/api/tasks/${lavadora.id}`, { rateCents: 500 });
    month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    row = month.children.find((c) => c.userId === child.id);
    assert.equal(row.rows.find((r) => r.taskId === lavadora.id).amountCents, 1000);

    // Dinero: ganado 13,00 €, pago parcial 5,00 €, bonificación 2,00 €.
    const pay = await s.call('POST', '/api/payments', { userId: child.id, amountCents: 500, date: d, note: 'Primera parte' });
    assert.equal(pay.status, 201);
    const adj = await s.call('POST', '/api/adjustments', { userId: child.id, amountCents: 200, reason: 'Bono', date: d });
    assert.equal(adj.status, 201);
    let money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    let kid = money.children.find((c) => c.userId === child.id);
    assert.equal(kid.totalEarnedCents, 1300);
    assert.equal(kid.totalPaidCents, 500);
    assert.equal(kid.adjustmentsCents, 200);
    assert.equal(kid.balanceCents, 1000);
    assert.equal(kid.months.find((m) => m.month === M).totalCents, 1300);

    // Meta de 20 €: aún no cumplida; el propio hijo puede crearla.
    const kidLogin = await s.call('POST', '/api/auth/login', { userId: child.id, secret: '4321' }, { as: 'kid' });
    assert.equal(kidLogin.status, 200);
    const goal = await s.call('POST', '/api/goals', { name: 'Bici', icon: '🚲', targetCents: 2000 }, { as: 'kid' });
    assert.equal(goal.status, 201, JSON.stringify(goal.data));
    const goals = (await s.call('GET', '/api/goals', undefined, { as: 'kid' })).data;
    assert.equal(goals.goals.length, 1);
    // No puede borrar metas de otro.
    assert.equal((await s.call('PATCH', `/api/goals/${goal.data.id}`, { name: 'Otra' }, { as: 'kid' })).status, 200);

    // Logros: primera tarea y doble esfuerzo conseguidos.
    const ach = (await s.call('GET', `/api/achievements?date=${today}`)).data;
    const kidAch = ach.children.find((c) => c.userId === child.id);
    assert.ok(kidAch.achievements.find((a) => a.id === 'primera').earned);
    assert.ok(kidAch.achievements.find((a) => a.id === 'doble').earned);

    // CSV mensual.
    const csv = await s.call('GET', `/api/export/csv?year=${Y}&month=${M}`);
    assert.equal(csv.status, 200);
    assert.match(String(csv.data), /RESUMEN DEL MES/);
    assert.match(String(csv.data), /REGISTRO DIARIO/);
    assert.match(String(csv.data), /Francisco;Lavadora;2;5,00;10,00/);

    // Historial y borrar pago.
    const hist = (await s.call('GET', `/api/history?year=${Y}`)).data;
    assert.equal(hist.children.find((c) => c.userId === child.id).yearTotalCents, 1300);
    assert.equal((await s.call('DELETE', `/api/payments/${pay.data.id}`)).status, 200);
    money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    kid = money.children.find((c) => c.userId === child.id);
    assert.equal(kid.balanceCents, 1500);
  } finally {
    s.close();
  }
});

test('un administrador puede ganar propinas y tener su propia hucha', async () => {
  const s = await makeServer();
  try {
    const admin = await setupFamily(s);
    const users = (await s.call('GET', '/api/users')).data;
    const padre = users.find((u) => u.role === 'admin' && u.id !== admin.id);
    const tasks = (await s.call('GET', '/api/tasks')).data;
    const lavadora = tasks[0];

    // De serie, los administradores no participan en las tareas.
    assert.equal(admin.earns, false);
    assert.equal(users.find((u) => u.id === admin.id).earns, false);
    let home = (await s.call('GET', `/api/home?date=${today}`)).data;
    assert.ok(!home.children.some((c) => c.id === admin.id));
    const denied = await s.call('POST', '/api/entries/increment', { opId: 'op-adm-self-0', taskId: lavadora.id, date: today, delta: 1, userId: admin.id });
    assert.equal(denied.status, 400);
    assert.equal((await s.call('POST', '/api/payments', { userId: padre.id, amountCents: 100, date: today })).status, 400);
    assert.equal((await s.call('POST', '/api/goals', { userId: padre.id, name: 'Café', targetCents: 500 })).status, 400);

    // Activar «También gana propinas» en la propia cuenta.
    const patch = await s.call('PATCH', `/api/users/${admin.id}`, { earns: true });
    assert.equal(patch.status, 200, JSON.stringify(patch.data));
    assert.equal(patch.data.earns, true);
    const status = await s.call('GET', '/api/auth/status');
    assert.equal(status.data.user.earns, true);

    home = (await s.call('GET', `/api/home?date=${today}`)).data;
    assert.ok(home.children.some((c) => c.id === admin.id && c.totalCents === 0));

    // Marca una tarea para sí: 4 € a su hucha.
    const inc = await s.call('POST', '/api/entries/increment', { opId: 'op-adm-self-1', taskId: lavadora.id, date: today, delta: 1, userId: admin.id });
    assert.equal(inc.status, 200, JSON.stringify(inc.data));
    assert.equal(inc.data.count, 1);

    home = (await s.call('GET', `/api/home?date=${today}`)).data;
    const self = home.children.find((c) => c.id === admin.id);
    assert.equal(self.totalCents, 400);
    assert.equal(self.balanceCents, 400);

    const month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    assert.equal(month.children.find((c) => c.userId === admin.id).totalCents, 400);

    let money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    let me = money.children.find((c) => c.userId === admin.id);
    assert.equal(me.totalEarnedCents, 400);
    assert.equal(me.balanceCents, 400);

    // Meta y pago propios, igual que cualquier hijo.
    const goal = await s.call('POST', '/api/goals', { userId: admin.id, name: 'Café especial', icon: '☕', targetCents: 500 });
    assert.equal(goal.status, 201, JSON.stringify(goal.data));
    const pay = await s.call('POST', '/api/payments', { userId: admin.id, amountCents: 150, date: today, note: 'Retirado' });
    assert.equal(pay.status, 201, JSON.stringify(pay.data));
    money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    me = money.children.find((c) => c.userId === admin.id);
    assert.equal(me.balanceCents, 250);

    // Logros y exportación incluyen al administrador que gana.
    const ach = (await s.call('GET', `/api/achievements?date=${today}`)).data;
    assert.ok(ach.children.some((c) => c.userId === admin.id));
    const csv = await s.call('GET', `/api/export/csv?year=${Y}&month=${M}`);
    assert.match(String(csv.data), /Madre;Lavadora;1;4,00;4,00/);

    // Desactivarlo lo saca de las listas, pero conserva su historial.
    await s.call('PATCH', `/api/users/${admin.id}`, { earns: false });
    home = (await s.call('GET', `/api/home?date=${today}`)).data;
    assert.ok(!home.children.some((c) => c.id === admin.id));
    money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    assert.ok(!money.children.some((c) => c.userId === admin.id));
    await s.call('PATCH', `/api/users/${admin.id}`, { earns: true });
    money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    assert.equal(money.children.find((c) => c.userId === admin.id).balanceCents, 250);

    // La opción es solo para administradores: los hijos ya ganan siempre.
    const kid = (await s.call('POST', '/api/users', { name: 'Hija', role: 'child', pin: '1234' })).data;
    assert.equal(kid.earns, false);
    assert.equal((await s.call('PATCH', `/api/users/${kid.id}`, { earns: true })).status, 400);
  } finally {
    s.close();
  }
});

test('modo vacaciones, ajustes y versión', async () => {
  const s = await makeServer();
  try {
    await setupFamily(s);
    const child = (await s.call('POST', '/api/users', { name: 'María', role: 'child', pin: '1234' })).data;
    const tasks = (await s.call('GET', '/api/tasks')).data;
    const t = tasks[0];

    const patch = await s.call('PATCH', '/api/settings', { vacationFrom: today, vacationTo: today, reminderTime: '21:30' });
    assert.equal(patch.status, 200, JSON.stringify(patch.data));
    assert.equal(patch.data.vacation.from, today);
    assert.equal(patch.data.reminderTime, '21:30');
    const badDate = await s.call('PATCH', '/api/settings', { vacationFrom: '2027-02-30', vacationTo: '2027-03-01' });
    assert.equal(badDate.status, 400);

    // El recordatorio push no debe romperse si no hay suscripciones.
    const key = await s.call('GET', '/api/push/key');
    assert.equal(key.status, 200);
    assert.ok(key.data.publicKey.length > 20);

    const home = await s.call('GET', `/api/home?date=${today}`);
    assert.equal(home.data.vacation.active, true);

    const ver = await s.call('GET', '/api/version');
    assert.deepEqual(ver.data, { version: '1.0.0-test', buildId: 'test' });

    // Backup manual.
    const backup = await s.call('POST', '/api/backup', {});
    assert.equal(backup.status, 200, JSON.stringify(backup.data));
    assert.ok(fs.existsSync(path.join(s.dataDir, 'backups', backup.data.file)));

    // Auditoría con entradas.
    const audit = await s.call('GET', '/api/audit?limit=20');
    assert.equal(audit.status, 200);
    assert.ok(audit.data.length > 0);

    // Eliminar una tarea la oculta pero conserva el historial.
    const del = await s.call('DELETE', `/api/tasks/${t.id}`);
    assert.equal(del.status, 200);
    const list = await s.call('GET', '/api/tasks');
    assert.equal(list.data.length, 2);
    const homeClosed = await s.call('PATCH', '/api/users/' + child.id, { active: false });
    assert.equal(homeClosed.status, 200);
    const noLogin = await s.call('POST', '/api/auth/login', { userId: child.id, secret: '1234' }, { as: 'kid' });
    assert.equal(noLogin.status, 401);
  } finally {
    s.close();
  }
});

test('v3: semanal (mes del domingo), subtareas automáticas, especial, ánimos, prefs y más logros', async () => {
  const s = await makeServer();
  try {
    await setupFamily(s);
    const child = (await s.call('POST', '/api/users', { name: 'Leo', role: 'child', pin: '4321' })).data;
    assert.equal((await s.call('POST', '/api/auth/login', { userId: child.id, secret: '4321' }, { as: 'kid' })).status, 200);

    // 1. Tarea con subtareas: al marcar la última se completa y paga 1 vez.
    const bath = (await s.call('POST', '/api/tasks', {
      name: 'Limpieza baño', icon: '🚿', rateCents: 300, frequency: 'daily',
      subtasks: ['Lavabo', 'Suelo'],
    })).data;
    assert.equal(bath.frequency, 'daily');
    assert.deepEqual(bath.subtasks, ['Lavabo', 'Suelo']);

    const sub1 = (await s.call('POST', '/api/entries/subtask', { taskId: bath.id, date: today, subtask: 'Lavabo', done: true }, { as: 'kid' })).data;
    assert.equal(sub1.completed, false);
    assert.equal(sub1.count, 0);
    let home = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' })).data;
    assert.equal(home.children.find((c) => c.id === child.id).totalCents, 0);

    const sub2 = (await s.call('POST', '/api/entries/subtask', { taskId: bath.id, date: today, subtask: 'Suelo', done: true }, { as: 'kid' })).data;
    assert.equal(sub2.completed, true);
    assert.equal(sub2.count, 1);
    home = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' })).data;
    assert.equal(home.children.find((c) => c.id === child.id).totalCents, 300);

    // 2. Tarea semanal: se paga en el mes del DOMINGO y no admite increment diario.
    const weekly = (await s.call('POST', '/api/tasks', {
      name: 'Cuarto recogido', icon: '🛏️', rateCents: 500, frequency: 'weekly',
    })).data;
    const deniedInc = await s.call('POST', '/api/entries/increment', { opId: 'op-weekly-bad-1', taskId: weekly.id, date: today, delta: 1, userId: child.id });
    assert.equal(deniedInc.status, 400);

    // Semana entre diciembre 2025 y enero 2026 (lunes 2025-12-29 -> domingo 2026-01-04).
    const rev = (await s.call('POST', '/api/entries/weekly', {
      userId: child.id, taskId: weekly.id, weekStart: '2025-12-29', status: 'done',
    })).data;
    assert.equal(rev.sundayDate, '2026-01-04');
    const dec = (await s.call('GET', '/api/month?year=2025&month=12')).data;
    const jan = (await s.call('GET', '/api/month?year=2026&month=1')).data;
    assert.equal(dec.children.find((c) => c.userId === child.id)?.totalCents || 0, 0);
    assert.equal(jan.children.find((c) => c.userId === child.id).totalCents, 500);

    // Si enero 2026 se cierra, no se puede cambiar esa revisión semanal.
    await s.call('POST', '/api/month/close', { year: 2026, month: 1 });
    const blocked = await s.call('POST', '/api/entries/weekly', {
      userId: child.id, taskId: weekly.id, weekStart: '2025-12-29', status: 'missed',
    });
    assert.equal(blocked.status, 409);

    // 3. Tarea especial: aparece en Hoy y respeta su fecha.
    const special = (await s.call('POST', '/api/tasks', {
      name: 'Ayudar con maletas', icon: '✨', rateCents: 400, frequency: 'special', specialDate: today,
    })).data;
    assert.equal(special.frequency, 'special');
    home = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' })).data;
    assert.ok(home.tasks.some((t) => t.id === special.id && t.frequency === 'special'));

    // 4. Ánimos de padres y marcar como visto.
    const cheer = await s.call('POST', '/api/cheers', { toUserId: child.id, emoji: '👏', label: '¡Bravo!' });
    assert.equal(cheer.status, 201);
    const childDenied = await s.call('POST', '/api/cheers', { toUserId: child.id, emoji: '👏' }, { as: 'kid' });
    assert.equal(childDenied.status, 403);
    home = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' })).data;
    assert.equal(home.unreadCheers.length, 1);
    assert.equal(home.unreadCheers[0].emoji, '👏');
    await s.call('POST', '/api/cheers/seen', { ids: [home.unreadCheers[0].id] }, { as: 'kid' });
    home = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'kid' })).data;
    assert.equal(home.unreadCheers.length, 0);

    // 5. Preferencias de notificación por usuario.
    const prefs = (await s.call('PATCH', '/api/push/prefs', { cheer: false, weekly: true }, { as: 'kid' })).data;
    assert.equal(prefs.cheer, false);
    assert.equal(prefs.weekly, true);
    assert.equal(prefs.reminder, true);

    // 6. Logros ampliados (>= 30) incluyendo 'semanal1'.
    const ach = (await s.call('GET', `/api/achievements?date=${today}`, undefined, { as: 'kid' })).data;
    const leoAch = ach.children.find((c) => c.userId === child.id).achievements;
    assert.ok(leoAch.length >= 30);
    assert.equal(leoAch.find((a) => a.id === 'semanal1').earned, true);
  } finally {
    s.close();
  }
});

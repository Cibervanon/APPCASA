import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { addDays, zonedNow } from '../src/util.js';

// Pruebas con una familia numerosa: muchos hijos, varios administradores, permisos,
// cambio de PIN y de perfil, cuentas pausadas/eliminadas, límites y concurrencia.
async function makeServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'appcasa-many-'));
  const db = openDb(dataDir);
  const cfg = { port: 0, host: '127.0.0.1', dataDir, webDir: path.join(dataDir, 'noweb'), version: { version: '1.1.0-test', buildId: 'test' } };
  const app = createApp({ db, cfg });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const cookies = new Map();

  async function call(method, url, body, { as } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const key = as || 'default';
    const cookie = cookies.get(key);
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookies.set(key, setCookie.split(';')[0]);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
  }

  return { call, close: () => { server.closeAllConnections?.(); server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

const today = zonedNow('Europe/Madrid').date;
const [Y, M] = today.split('-').map(Number);
const otherDate = today === `${Y}-${String(M).padStart(2, '0')}-01`
  ? `${Y}-${String(M).padStart(2, '0')}-02`
  : `${Y}-${String(M).padStart(2, '0')}-01`;

async function setupFamily(s) {
  const res = await s.call('POST', '/api/auth/setup', {
    familyName: 'Familia Numerosa',
    admins: [
      { name: 'Madre', password: 'secreto123', color: '#0A84FF', avatar: '👩' },
      { name: 'Padre', password: 'secreto456', color: '#34C759', avatar: '👨' },
    ],
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.user;
}

test('familia numerosa: permisos, PIN, perfil, cuentas y límites', async () => {
  const s = await makeServer();
  try {
    const madre = await setupFamily(s);
    const users0 = (await s.call('GET', '/api/users')).data;
    const padre = users0.find((u) => u.name === 'Padre');
    assert.equal((await s.call('POST', '/api/auth/login', { userId: padre.id, secret: 'secreto456' }, { as: 'padre' })).status, 200);

    // ---- Altas: 5 hijos, un tercer administrador y varios rechazos de validación ----
    const defs = [
      { name: 'Francisco', pin: '1111', color: '#0A84FF', avatar: '👦' },
      { name: 'María', pin: '2222', color: '#FF375F', avatar: '👧' },
      { name: 'Lucía', pin: '3333', color: '#FF9F0A', avatar: '🦊' },
      { name: 'Mateo', pin: '4444', color: '#34C759', avatar: '🐼' },
      { name: 'Hugo', pin: '5555', color: '#BF5AF2', avatar: '🐱' },
    ];
    const kids = {};
    for (const d of defs) {
      const r = await s.call('POST', '/api/users', { ...d, role: 'child' });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      kids[d.name] = r.data;
    }
    const abuela = await s.call('POST', '/api/users', { name: 'Abuela', role: 'admin', password: 'abuela12345', color: '#5AC8FA', avatar: '👵' });
    assert.equal(abuela.status, 201, JSON.stringify(abuela.data));

    assert.equal((await s.call('POST', '/api/users', { name: 'maría', role: 'child', pin: '1234' })).status, 409, 'nombre repetido');
    assert.equal((await s.call('POST', '/api/users', { name: 'Peque', role: 'child', pin: '123' })).status, 400, 'PIN corto');
    assert.equal((await s.call('POST', '/api/users', { name: 'Peque', role: 'child', pin: '12a4' })).status, 400, 'PIN con letras');
    assert.equal((await s.call('POST', '/api/users', { name: 'Otro', role: 'admin', password: 'corta' })).status, 400, 'contraseña corta');
    assert.equal((await s.call('POST', '/api/users', { name: '', role: 'child', pin: '1234' })).status, 400, 'sin nombre');

    const accounts = (await s.call('GET', '/api/auth/accounts')).data;
    assert.equal(accounts.filter((a) => a.role === 'child').length, 5);
    assert.equal(accounts.filter((a) => a.role === 'admin').length, 3);
    assert.equal(accounts[0].role, 'child', 'los hijos aparecen primero en la pantalla de entrada');
    assert.ok(!('pin_hash' in accounts[0]) && !('password_hash' in accounts[0]), 'la lista pública no expone hashes');

    // ---- Cada hijo entra con su PIN en su propia sesión ----
    const jars = { Francisco: 'f', María: 'm', Lucía: 'l', Mateo: 'ma', Hugo: 'h' };
    for (const d of defs) {
      assert.equal((await s.call('POST', '/api/auth/login', { userId: kids[d.name].id, secret: '0000' }, { as: jars[d.name] + 'bad' })).status, 401);
      const login = await s.call('POST', '/api/auth/login', { userId: kids[d.name].id, secret: d.pin }, { as: jars[d.name] });
      assert.equal(login.status, 200, login.data && login.data.error);
      assert.equal(login.data.user.name, d.name);
    }

    const tasks = (await s.call('GET', '/api/tasks')).data;
    const [lavadora, lavavajillas, suelo] = tasks;

    // Lucía ve a sus hermanos (transparencia), pero solo marca lo suyo.
    const homeLucia = await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'l' });
    assert.equal(homeLucia.status, 200);
    assert.equal(homeLucia.data.viewerRole, 'child');
    assert.equal(homeLucia.data.children.length, 5);
    assert.deepEqual(homeLucia.data.children.map((c) => c.name).sort(), defs.map((d) => d.name).sort());
    const foreign = await s.call('POST', '/api/entries/increment', { opId: 'op-foreign-lucia', taskId: lavadora.id, date: today, delta: 1, userId: kids.Francisco.id }, { as: 'l' });
    assert.equal(foreign.status, 403);
    const oldDate = addDays(today, -3);
    if (M === Number(oldDate.slice(5, 7)) && Y === Number(oldDate.slice(0, 4))) {
      assert.equal((await s.call('POST', '/api/entries/increment', { opId: 'op-old-lucia', taskId: lavadora.id, date: oldDate, delta: 1 }, { as: 'l' })).status, 403, 'fuera de ±1 día');
    }
    assert.equal((await s.call('POST', '/api/entries/increment', { opId: 'op-lucia-1', taskId: suelo.id, date: today, delta: 1 }, { as: 'l' })).status, 200);
    assert.equal((await s.call('POST', '/api/entries/increment', { opId: 'op-lucia-2', taskId: suelo.id, date: today, delta: 1 }, { as: 'l' })).status, 200);

    // El padre puede marcar por Hugo y editar el día de Mateo.
    const byHugo = await s.call('POST', '/api/entries/increment', { opId: 'op-padre-hugo-1', taskId: lavavajillas.id, date: today, delta: 1, userId: kids.Hugo.id }, { as: 'padre' });
    assert.equal(byHugo.status, 200);
    const editMateo = await s.call('PUT', '/api/entries/day', { userId: kids.Mateo.id, date: otherDate, counts: { [lavadora.id]: 2, [lavavajillas.id]: 1 } }, { as: 'padre' });
    assert.equal(editMateo.status, 200, JSON.stringify(editMateo.data));

    // Un hijo no puede hacer nada de administración.
    const forbidden = [
      ['GET', '/api/users'],
      ['POST', '/api/tasks', { name: 'Coche', icon: '🚗', rateCents: 500 }],
      ['PATCH', '/api/tasks/' + lavadora.id, { rateCents: 999 }],
      ['PATCH', `/api/users/${kids.María.id}`, { name: 'Cambiada' }],
      ['DELETE', `/api/users/${kids.María.id}`],
      ['POST', '/api/payments', { userId: kids.María.id, amountCents: 500 }],
      ['POST', '/api/adjustments', { userId: kids.María.id, amountCents: 100, reason: 'x' }],
      ['POST', '/api/month/close', { year: Y, month: M }],
      ['POST', '/api/backup', {}],
      ['GET', '/api/audit'],
      ['PATCH', '/api/settings', { familyName: 'Otra' }],
      ['PUT', '/api/entries/day', { userId: kids.María.id, date: today, counts: {} }],
    ];
    for (const [method, url, body] of forbidden) {
      const r = await s.call(method, url, body, { as: 'f' });
      assert.equal(r.status, 403, `${method} ${url} debería ser 403 y fue ${r.status}`);
    }

    // Los hijos sí pueden consultar mes, dinero, metas, logros y su CSV.
    for (const url of [`/api/month?year=${Y}&month=${M}`, `/api/money?year=${Y}`, '/api/goals', '/api/achievements', `/api/export/csv?year=${Y}&month=${M}`, '/api/home']) {
      assert.equal((await s.call('GET', url, undefined, { as: 'f' })).status, 200, `GET ${url}`);
    }
    // El hijo no puede usar el cambio de contraseña de adultos.
    assert.equal((await s.call('POST', '/api/auth/password', { current: '1111', next: 'nuevaClave1' }, { as: 'f' })).status, 403);

    // ---- Metas: cada uno crea las suyas; nadie toca las del hermano ----
    assert.equal((await s.call('POST', '/api/goals', { userId: kids.María.id, name: 'Regalo', targetCents: 2000 }, { as: 'f' })).status, 403, 'meta para otro');
    const goalMaria = await s.call('POST', '/api/goals', { userId: kids.María.id, name: 'Bici', icon: '🚲', targetCents: 5000 }, { as: 'padre' });
    assert.equal(goalMaria.status, 201);
    const goalPropia = await s.call('POST', '/api/goals', { name: 'Balón', icon: '⚽', targetCents: 2000 }, { as: 'f' });
    assert.equal(goalPropia.status, 201);
    assert.equal((await s.call('PATCH', `/api/goals/${goalMaria.data.id}`, { name: 'Mía' }, { as: 'f' })).status, 403);
    assert.equal((await s.call('DELETE', `/api/goals/${goalMaria.data.id}`, undefined, { as: 'f' })).status, 403);
    assert.equal((await s.call('PATCH', `/api/goals/${goalMaria.data.id}`, { name: 'Bicicleta nueva' }, { as: 'padre' })).status, 200);

    // ---- Cambiar el PIN propio (Francisco) ----
    const francisco = kids.Francisco;
    assert.equal((await s.call('POST', '/api/auth/login', { userId: francisco.id, secret: '1111' }, { as: 'f2' })).status, 200, 'segunda sesión');
    assert.equal((await s.call('POST', '/api/auth/pin', { current: '9999', next: '2468' }, { as: 'f' })).status, 400, 'PIN actual incorrecto');
    assert.equal((await s.call('POST', '/api/auth/pin', { current: '1111', next: '12' }, { as: 'f' })).status, 400, 'PIN nuevo inválido');
    assert.equal((await s.call('POST', '/api/auth/pin', { current: '1111', next: '1111' }, { as: 'f' })).status, 400, 'mismo PIN');
    const pinChange = await s.call('POST', '/api/auth/pin', { current: '1111', next: '2468' }, { as: 'f' });
    assert.equal(pinChange.status, 200, JSON.stringify(pinChange.data));
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { as: 'f' })).status, 200, 'la sesión actual sigue activa');
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { as: 'f2' })).status, 401, 'las otras sesiones se cierran');
    assert.equal((await s.call('POST', '/api/auth/login', { userId: francisco.id, secret: '1111' }, { as: 'f-old' })).status, 401, 'el PIN viejo ya no vale');
    assert.equal((await s.call('POST', '/api/auth/login', { userId: francisco.id, secret: '2468' }, { as: 'f-new' })).status, 200, 'el PIN nuevo sí vale');

    // Un administrador no usa el cambio de PIN de hijos.
    assert.equal((await s.call('POST', '/api/auth/pin', { current: '1234', next: '5678' }, { as: 'padre' })).status, 403);

    // El padre restablece el PIN de Francisco desde Familia: se cierran todas sus sesiones.
    const adminPin = await s.call('PATCH', `/api/users/${francisco.id}`, { pin: '1357' }, { as: 'padre' });
    assert.equal(adminPin.status, 200);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { as: 'f' })).status, 401, 'sesión cerrada tras cambio por un adulto');
    assert.equal((await s.call('POST', '/api/auth/login', { userId: francisco.id, secret: '1357' }, { as: 'f3' })).status, 200);

    // ---- Mi perfil: personaje y color ----
    const prof = await s.call('PATCH', '/api/auth/profile', { avatar: '🦄', color: '#BF5AF2', role: 'admin', name: 'Otro' }, { as: 'm' });
    assert.equal(prof.status, 200, JSON.stringify(prof.data));
    assert.equal(prof.data.user.avatar, '🦄');
    assert.equal(prof.data.user.color, '#BF5AF2');
    assert.equal(prof.data.user.role, 'child', 'no se puede cambiar el rol desde el perfil');
    assert.equal(prof.data.user.name, 'María', 'no se puede cambiar el nombre desde el perfil');
    const accounts2 = (await s.call('GET', '/api/auth/accounts')).data;
    assert.equal(accounts2.find((a) => a.id === kids.María.id).avatar, '🦄');
    assert.equal((await s.call('PATCH', '/api/auth/profile', { color: 'rojo' }, { as: 'm' })).status, 400);
    assert.equal((await s.call('PATCH', '/api/auth/profile', { avatar: 'x'.repeat(13) }, { as: 'm' })).status, 400);
    const profPadre = await s.call('PATCH', '/api/auth/profile', { avatar: '🦸', color: '#FF9F0A' }, { as: 'padre' });
    assert.equal(profPadre.status, 200);
    assert.equal(profPadre.data.user.avatar, '🦸');
    // La sesión de María conserva el avatar nuevo.
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { as: 'm' })).data.user.avatar, '🦄');

    // ---- Eliminar, pausar y reactivar cuentas ----
    // Hugo tiene una tarea marcada: no se puede eliminar, hay que pausarlo.
    assert.equal((await s.call('DELETE', `/api/users/${kids.Hugo.id}`)).status, 409, 'con historial no se elimina');
    // María tiene una meta: tampoco se puede eliminar.
    assert.equal((await s.call('DELETE', `/api/users/${kids.María.id}`)).status, 409);
    // Una cuenta recién creada y sin historial sí se puede eliminar.
    const temporal = await s.call('POST', '/api/users', { name: 'Temporal', role: 'child', pin: '7777' });
    assert.equal(temporal.status, 201);
    assert.equal((await s.call('DELETE', `/api/users/${temporal.data.id}`)).status, 200);
    assert.ok(!(await s.call('GET', '/api/users')).data.some((u) => u.id === temporal.data.id));
    assert.ok(!(await s.call('GET', '/api/auth/accounts')).data.some((a) => a.id === temporal.data.id));
    // Lucía tiene tareas marcadas: se pausa y se reactiva sin perder nada.
    const offLucia = await s.call('PATCH', `/api/users/${kids.Lucía.id}`, { active: false });
    assert.equal(offLucia.status, 200);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { as: 'l' })).status, 401, 'la sesión de una cuenta pausada se cierra');
    assert.equal((await s.call('POST', '/api/auth/login', { userId: kids.Lucía.id, secret: '3333' }, { as: 'l2' })).status, 401);
    assert.ok(!(await s.call('GET', '/api/auth/accounts')).data.some((a) => a.id === kids.Lucía.id), 'las cuentas pausadas no salen en la entrada');
    assert.equal((await s.call('PATCH', `/api/users/${kids.Lucía.id}`, { active: true })).status, 200);
    assert.equal((await s.call('POST', '/api/auth/login', { userId: kids.Lucía.id, secret: '3333' }, { as: 'l3' })).status, 200);
    const month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`, undefined, { as: 'l3' })).data;
    const luciaRow = month.children.find((c) => c.userId === kids.Lucía.id);
    assert.equal(luciaRow.rows.find((r) => r.taskId === suelo.id).count, 2, 'las marcas de Lucía siguen ahí tras reactivarla');

    // Nadie puede borrar ni desactivar su propia cuenta; siempre queda al menos un administrador.
    assert.equal((await s.call('PATCH', `/api/users/${madre.id}`, { active: false })).status, 400);
    assert.equal((await s.call('DELETE', `/api/users/${madre.id}`)).status, 400);
    assert.equal((await s.call('DELETE', `/api/users/${abuela.data.id}`)).status, 200, 'un administrador sin historial se puede eliminar');

    // ---- Muchas marcas a la vez (idempotencia y tope de 20) ----
    const ops = Array.from({ length: 12 }, (_, i) => s.call('POST', '/api/entries/increment', { opId: `op-parallel-mateo-${i}`, taskId: lavadora.id, date: today, delta: 1 }, { as: 'ma' }));
    const results = await Promise.all(ops);
    assert.ok(results.every((r) => r.status === 200), 'todas las marcas en paralelo responden 200');
    let homeMateo = (await s.call('GET', `/api/home?date=${today}`, undefined, { as: 'ma' })).data;
    assert.equal(homeMateo.children.find((c) => c.id === kids.Mateo.id).counts[lavadora.id], 12);
    const replay = await s.call('POST', '/api/entries/increment', { opId: 'op-parallel-mateo-3', taskId: lavadora.id, date: today, delta: 1 }, { as: 'ma' });
    assert.equal(replay.data.duplicate, true);
    assert.equal(replay.data.count, 12, 'reenviar una operación no duplica');
    for (let i = 0; i < 10; i++) await s.call('POST', '/api/entries/increment', { opId: `op-max-mateo-${i}`, taskId: lavadora.id, date: today, delta: 1 }, { as: 'ma' });
    const over = await s.call('POST', '/api/entries/increment', { opId: 'op-max-mateo-extra', taskId: lavadora.id, date: today, delta: 1 }, { as: 'ma' });
    assert.equal(over.data.count, 20, 'el máximo por tarea y día es 20');

    // ---- Límite de intentos: 8 fallos y bloqueo temporal ----
    const rate = await s.call('POST', '/api/users', { name: 'Pruebas', role: 'child', pin: '9999' });
    assert.equal(rate.status, 201);
    for (let i = 0; i < 8; i++) {
      assert.equal((await s.call('POST', '/api/auth/login', { userId: rate.data.id, secret: '0000' })).status, 401, `fallo ${i + 1}`);
    }
    assert.equal((await s.call('POST', '/api/auth/login', { userId: rate.data.id, secret: '9999' })).status, 429, 'bloqueado tras 8 fallos');

    // Límite también al probar PINes actuales en el cambio de PIN de Mateo.
    for (let i = 0; i < 8; i++) {
      assert.equal((await s.call('POST', '/api/auth/pin', { current: '0000', next: '8642' }, { as: 'ma' })).status, 400);
    }
    assert.equal((await s.call('POST', '/api/auth/pin', { current: '4444', next: '8642' }, { as: 'ma' })).status, 429, 'bloqueado tras 8 PINes actuales fallidos');

    // ---- Registro de actividad ----
    const audit = (await s.call('GET', '/api/audit?limit=300')).data;
    const actions = new Set(audit.map((a) => a.action));
    for (const expected of ['family.create', 'user.create', 'user.profile', 'user.pin', 'user.update', 'user.delete', 'entry.add', 'goal.create']) {
      assert.ok(actions.has(expected), `falta en auditoría: ${expected}`);
    }
  } finally {
    s.close();
  }
});

test('familia numerosa: totales, saldos y cierre de mes correctos para 6 hijos', async () => {
  const s = await makeServer();
  try {
    await setupFamily(s);
    const tasks = (await s.call('GET', '/api/tasks')).data;
    const [lavadora, lavavajillas, suelo] = tasks;

    // 6 hijos con marcas distintas.
    const plan = [
      { name: 'Hijo 1', pin: '1001', counts: { [lavadora.id]: 3, [lavavajillas.id]: 2 } },
      { name: 'Hijo 2', pin: '1002', counts: { [lavadora.id]: 1, [suelo.id]: 4 } },
      { name: 'Hijo 3', pin: '1003', counts: { [lavavajillas.id]: 5 } },
      { name: 'Hijo 4', pin: '1004', counts: { [lavadora.id]: 2, [lavavajillas.id]: 1, [suelo.id]: 1 } },
      { name: 'Hijo 5', pin: '1005', counts: { [suelo.id]: 2 } },
      { name: 'Hijo 6', pin: '1006', counts: {} },
    ];
    const kids = [];
    for (const p of plan) {
      const u = await s.call('POST', '/api/users', { name: p.name, role: 'child', pin: p.pin });
      assert.equal(u.status, 201, JSON.stringify(u.data));
      kids.push({ ...p, id: u.data.id });
      const counts = {};
      for (const [taskId, n] of Object.entries(p.counts)) counts[taskId] = n;
      const edit = await s.call('PUT', '/api/entries/day', { userId: u.data.id, date: today, counts });
      assert.equal(edit.status, 200, `${p.name}: ${JSON.stringify(edit.data)}`);
    }

    // Cada uno entra por su cuenta.
    for (const k of kids) {
      assert.equal((await s.call('POST', '/api/auth/login', { userId: k.id, secret: k.pin }, { as: `k${k.id}` })).status, 200);
    }

    // Totales esperados del mes: 4 € lavadora, 3 € lavavajillas, 4 € suelo.
    const expected = {
      'Hijo 1': 3 * 400 + 2 * 300,
      'Hijo 2': 1 * 400 + 4 * 400,
      'Hijo 3': 5 * 300,
      'Hijo 4': 2 * 400 + 1 * 300 + 1 * 400,
      'Hijo 5': 2 * 400,
      'Hijo 6': 0,
    };
    const month = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    assert.equal(month.children.length, 6);
    for (const k of kids) {
      const row = month.children.find((c) => c.userId === k.id);
      assert.equal(row.totalCents, expected[k.name], `total del mes de ${k.name}`);
    }

    // Pagos y ajustes variados.
    const day = today;
    assert.equal((await s.call('POST', '/api/payments', { userId: kids[0].id, amountCents: 1000, date: day, note: 'Parte 1' })).status, 201);
    assert.equal((await s.call('POST', '/api/payments', { userId: kids[3].id, amountCents: 2000, date: day, note: 'Completo' })).status, 201);
    assert.equal((await s.call('POST', '/api/adjustments', { userId: kids[1].id, amountCents: 200, reason: 'Bono', date: day })).status, 201);
    assert.equal((await s.call('POST', '/api/adjustments', { userId: kids[2].id, amountCents: -100, reason: 'Descuento', date: day })).status, 201);
    assert.equal((await s.call('POST', '/api/adjustments', { userId: kids[5].id, amountCents: 0, reason: 'Nada', date: day })).status, 400);

    const money = (await s.call('GET', `/api/money?year=${Y}`)).data;
    assert.equal(money.children.length, 6);
    const expectedBalance = {
      'Hijo 1': expected['Hijo 1'] - 1000,
      'Hijo 2': expected['Hijo 2'] + 200,
      'Hijo 3': expected['Hijo 3'] - 100,
      'Hijo 4': expected['Hijo 4'] - 2000,
      'Hijo 5': expected['Hijo 5'],
      'Hijo 6': 0,
    };
    for (const k of kids) {
      const c = money.children.find((x) => x.userId === k.id);
      assert.equal(c.totalEarnedCents, expected[k.name], `ganado de ${k.name}`);
      assert.equal(c.balanceCents, expectedBalance[k.name], `saldo de ${k.name}`);
      assert.equal(c.months.find((m) => m.month === M).totalCents, expected[k.name], `mes de ${k.name}`);
    }

    // Metas: una por hijo y progreso visible para todos.
    for (const k of kids.slice(0, 4)) {
      const g = await s.call('POST', '/api/goals', { userId: k.id, name: `Meta de ${k.name}`, targetCents: 2000 });
      assert.equal(g.status, 201, JSON.stringify(g.data));
    }
    const goals = (await s.call('GET', '/api/goals', undefined, { as: `k${kids[0].id}` })).data;
    assert.equal(goals.goals.length, 4);
    assert.equal(goals.children.length, 6, 'el hijo ve el saldo pendiente de sus hermanos');

    // Logros: los 6 hijos aparecen.
    const ach = (await s.call('GET', '/api/achievements')).data;
    assert.equal(ach.children.length, 6);

    // Cierre del mes: foto fija para todos, sin cambios posteriores.
    const closed = await s.call('POST', '/api/month/close', { year: Y, month: M });
    assert.equal(closed.status, 200);
    assert.equal((await s.call('PUT', '/api/entries/day', { userId: kids[0].id, date: today, counts: { [lavadora.id]: 9 } })).status, 409);
    assert.equal((await s.call('POST', '/api/entries/increment', { opId: 'op-closed-kid', taskId: lavadora.id, date: today, delta: 1 }, { as: `k${kids[1].id}` })).status, 409);
    const closedMonth = (await s.call('GET', `/api/month?year=${Y}&month=${M}`, undefined, { as: `k${kids[0].id}` })).data;
    assert.equal(closedMonth.status, 'closed');
    for (const k of kids) {
      assert.equal(closedMonth.children.find((c) => c.userId === k.id).totalCents, expected[k.name], `mes cerrado de ${k.name}`);
    }
    // Reabrir y cambiar una tarifa sin aplicar a lo ya marcado.
    assert.equal((await s.call('POST', '/api/month/reopen', { year: Y, month: M })).status, 200);
    const rate = await s.call('PATCH', `/api/tasks/${suelo.id}`, { rateCents: 500, applyToOpenMonths: false });
    assert.equal(rate.status, 200);
    const afterRate = (await s.call('GET', `/api/month?year=${Y}&month=${M}`)).data;
    assert.equal(afterRate.children.find((c) => c.userId === kids[1].id).totalCents, expected['Hijo 2'], 'sin aplicar, el pasado no cambia');
    assert.equal(afterRate.children.find((c) => c.userId === kids[4].id).totalCents, expected['Hijo 5']);
  } finally {
    s.close();
  }
});

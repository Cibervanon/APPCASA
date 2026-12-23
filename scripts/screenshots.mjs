// Genera las capturas reales de la app para el README y la documentación.
// Requiere: servidor con los datos de demostración en marcha (npm run demo + npm start)
// y Google Chrome instalado. Uso: BASE_URL=http://127.0.0.1:8090 npm run screenshots
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'screenshots');
fs.mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8090';

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No se ha encontrado Google Chrome. Define CHROME_PATH.');
  process.exit(1);
}

const browser = await chromium.launch({ executablePath, headless: true });
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' };
const desktop = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, locale: 'es-ES', timezoneId: 'Europe/Madrid' };

async function apiLogin(context, userId, secret) {
  const res = await context.request.post(`${BASE}/api/auth/login`, { data: { userId, secret } });
  if (!res.ok()) throw new Error(`Login fallido ${userId}: ${res.status()} ${await res.text()}`);
}

async function shot(page, name, opts = {}) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, name), fullPage: !!opts.fullPage });
  console.log('Captura:', name);
}

// Captura de página completa sin la barra inferior fija (evita que salga en mitad de la imagen).
async function shotFull(page, name) {
  const tag = await page.addStyleTag({ content: '.tabbar{display:none!important} .main{padding-bottom:28px!important}' });
  await shot(page, name, { fullPage: true });
  await tag.evaluate((el) => el.remove());
}

const errors = [];
function watch(page, label) {
  page.on('pageerror', (err) => errors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`[${label}] console: ${msg.text()}`); });
}

// ---------- 1. Configuración inicial (captura con un servidor limpio no es necesaria: usamos login) ----------
// ---------- 2. Login móvil ----------
{
  const ctx = await browser.newContext(mobile);
  const page = await ctx.newPage();
  watch(page, 'login');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.account-grid');
  await shot(page, '01-inicio-sesion.png');
  // Abrir el teclado PIN de Francisco
  await page.getByRole('button', { name: /Francisco/ }).click();
  await page.waitForSelector('.pinpad');
  await page.getByRole('button', { name: 'Número 1' }).click();
  await page.getByRole('button', { name: 'Número 2' }).click();
  await shot(page, '02-pin.png');
  // Completar el PIN para entrar de verdad
  await page.getByRole('button', { name: 'Número 3' }).click();
  await page.getByRole('button', { name: 'Número 4' }).click();
  await page.waitForSelector('.hero', { timeout: 10000 });
  const heroText = await page.locator('.hero-amount').innerText();
  console.log('Hoy (Francisco) tras login:', heroText);
  await ctx.close();
}

// ---------- 3. Capturas con sesión de administradora (Mamá, id 1) ----------
{
  const ctx = await browser.newContext(mobile);
  await apiLogin(ctx, 1, 'demo1234');
  const page = await ctx.newPage();
  watch(page, 'admin-movil');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hero');
  await shot(page, '03-hoy.png');

  await page.goto(`${BASE}/mes`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.summary-card');
  await shotFull(page, '04-mes-resumen.png');

  await page.getByRole('tab', { name: 'Día a día' }).click();
  await page.waitForSelector('.day-list');
  await shotFull(page, '05-mes-dia-a-dia.png');

  await page.getByRole('tab', { name: 'Comparar' }).click();
  await page.waitForSelector('.compare-card');
  await shot(page, '06-mes-comparar.png');

  // Editar un día (hoja modal) como administradora
  await page.getByRole('tab', { name: 'Día a día' }).click();
  await page.locator('.day-row').nth(22).click();
  await page.waitForSelector('.sheet');
  await shot(page, '07-editar-dia.png');
  await page.keyboard.press('Escape');

  await page.goto(`${BASE}/dinero`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.money-card');
  await shotFull(page, '08-dinero.png');

  await page.goto(`${BASE}/metas`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.goal-card');
  await shotFull(page, '09-metas.png');

  await page.goto(`${BASE}/tareas`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.task-admin-row');
  await shot(page, '10-tareas.png');

  await page.goto(`${BASE}/familia`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.list-card');
  await shot(page, '11-familia.png');

  await page.goto(`${BASE}/ajustes`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.profile-card');
  await shotFull(page, '12-ajustes.png');
  await ctx.close();
}

// ---------- 4. Modo oscuro (Francisco) ----------
{
  const ctx = await browser.newContext({ ...mobile, colorScheme: 'dark' });
  await apiLogin(ctx, 3, '1234');
  const page = await ctx.newPage();
  watch(page, 'oscuro');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hero');
  await shot(page, '13-hoy-oscuro.png');
  await page.goto(`${BASE}/mes`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.summary-card');
  await shot(page, '14-mes-oscuro.png');
  await ctx.close();
}

// ---------- 4b. Mi perfil y cambio de PIN (Francisco, hijo) ----------
{
  const ctx = await browser.newContext(mobile);
  await apiLogin(ctx, 3, '1234');
  const page = await ctx.newPage();
  watch(page, 'perfil');
  await page.goto(`${BASE}/ajustes`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.profile-card');
  await page.getByRole('button', { name: 'Editar mi perfil' }).click();
  await page.waitForSelector('#profile-form');
  await shot(page, '17-mi-perfil.png');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#profile-form', { state: 'detached' });
  await page.getByRole('button', { name: /Cambiar mi PIN/ }).click();
  await page.waitForSelector('.field-pin');
  await page.locator('.field-pin').nth(0).fill('1234');
  await shot(page, '18-cambiar-pin.png');
  await ctx.close();
}

// ---------- 5. Escritorio ----------
{
  const ctx = await browser.newContext(desktop);
  await apiLogin(ctx, 1, 'demo1234');
  const page = await ctx.newPage();
  watch(page, 'escritorio');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hero');
  await shot(page, '15-escritorio-hoy.png');
  await page.goto(`${BASE}/mes`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.summary-card');
  await shot(page, '16-escritorio-mes.png');
  await ctx.close();
}

await browser.close();

if (errors.length) {
  console.log('Errores de navegador detectados:');
  for (const e of errors) console.log(' -', e);
  process.exitCode = 1;
} else {
  console.log('Sin errores de navegador.');
}

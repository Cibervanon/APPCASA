import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { startScheduler } from './scheduler.js';

const cfg = loadConfig();
const db = openDb(cfg.dataDir);
const app = createApp({ db, cfg });

const server = app.listen(cfg.port, cfg.host, () => {
  console.log(`AppCasa ${cfg.version.version} escuchando en http://${cfg.host}:${cfg.port}`);
  console.log(`Datos en: ${cfg.dataDir}`);
});

const stopScheduler = startScheduler(db, { dataDir: cfg.dataDir });

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`\n${signal} recibido: cerrando AppCasa…`);
  stopScheduler();
  server.close(() => {
    try { db.close(); } catch { /* ignorar */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

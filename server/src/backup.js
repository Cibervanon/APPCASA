import fs from 'node:fs';
import path from 'node:path';
import { setSetting } from './db.js';

const KEEP = 14;

export function backupDir(dataDir) {
  return path.join(dataDir, 'backups');
}

// Copia segura de la base de datos SQLite (VACUUM INTO) y limpieza de copias antiguas.
export function runBackup(db, dataDir, dateLabel) {
  const dir = backupDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `casa-${dateLabel}.db`;
  const file = path.join(dir, filename);
  if (fs.existsSync(file)) fs.rmSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^casa-\d{4}-\d{2}-\d{2}\.db$/.test(f))
    .sort();
  for (const old of files.slice(0, Math.max(0, files.length - KEEP))) {
    fs.rmSync(path.join(dir, old), { force: true });
  }
  const stamp = new Date().toISOString();
  setSetting(db, 'last_backup_date', dateLabel);
  setSetting(db, 'last_backup_at', stamp);
  return { file: filename, lastBackupAt: stamp };
}

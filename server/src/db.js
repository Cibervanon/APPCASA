import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = [
  `
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'child')),
    color TEXT NOT NULL DEFAULT '#0A84FF',
    avatar TEXT NOT NULL DEFAULT '',
    pin_hash TEXT,
    password_hash TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    user_agent TEXT
  );

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT '✅',
    rate_cents INTEGER NOT NULL CHECK (rate_cents >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    date TEXT NOT NULL,
    count INTEGER NOT NULL CHECK (count >= 1 AND count <= 20),
    rate_cents INTEGER NOT NULL CHECK (rate_cents >= 0),
    note TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (user_id, task_id, date)
  );
  CREATE INDEX idx_entries_date ON entries(date);
  CREATE INDEX idx_entries_task ON entries(task_id);

  CREATE TABLE entry_ops (
    op_id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE months (
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
    snapshot TEXT,
    closed_at TEXT,
    closed_by INTEGER REFERENCES users(id),
    PRIMARY KEY (year, month)
  );

  CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
  );

  CREATE TABLE adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    amount_cents INTEGER NOT NULL,
    reason TEXT NOT NULL,
    date TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
  );

  CREATE TABLE goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT '🎯',
    target_cents INTEGER NOT NULL CHECK (target_cents > 0),
    created_at TEXT NOT NULL
  );

  CREATE TABLE push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    summary TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL
  );
  `,
  // 2: los administradores pueden participar en las tareas y ganar propinas como los hijos.
  `
  ALTER TABLE users ADD COLUMN earns INTEGER NOT NULL DEFAULT 0;
  `,
  // 3: frecuencia de tareas (diaria/semanal/especial), subtareas, revisiones semanales, ánimos de padres y preferencias de avisos.
  `
  ALTER TABLE tasks ADD COLUMN frequency TEXT NOT NULL DEFAULT 'daily';
  ALTER TABLE tasks ADD COLUMN subtasks TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE tasks ADD COLUMN special_date TEXT;
  ALTER TABLE users ADD COLUMN notify_prefs TEXT NOT NULL DEFAULT '{}';

  CREATE TABLE entry_subtasks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    subtasks_done TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, task_id, date)
  );

  CREATE TABLE weekly_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    week_start TEXT NOT NULL,
    sunday_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'missed')) DEFAULT 'pending',
    rate_cents INTEGER NOT NULL CHECK (rate_cents >= 0),
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TEXT,
    UNIQUE (user_id, task_id, week_start)
  );
  CREATE INDEX idx_weekly_reviews_sunday ON weekly_reviews(sunday_date);
  CREATE INDEX idx_weekly_reviews_user ON weekly_reviews(user_id);

  CREATE TABLE cheers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    seen_at TEXT
  );
  CREATE INDEX idx_cheers_to ON cheers(to_user_id, seen_at);
  `,
];

function migrate(db) {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  for (let i = current; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'casa.db');
  let db;
  try {
    db = new DatabaseSync(file);
  } catch (err) {
    throw new Error(`No se puede abrir la base de datos en ${file}. Comprueba que la carpeta de datos existe y tiene permisos de escritura. (${err.message})`);
  }
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignorar */ }
    throw err;
  }
}

export function getSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(db, key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, String(value));
}

export function getBoolSetting(db, key, fallback = false) {
  const v = getSetting(db, key);
  if (v === null || v === undefined) return fallback;
  return v === '1' || v === 'true';
}

export function isSetupDone(db) {
  return getSetting(db, 'setup_done') === '1';
}

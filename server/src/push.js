import * as webpush from 'web-push';
import { getSetting, setSetting } from './db.js';

// Claves VAPID: se usan las del entorno si existen; si no, se generan una vez y se guardan en la base de datos.
export function getVapid(db) {
  let publicKey = process.env.VAPID_PUBLIC_KEY || getSetting(db, 'vapid_public');
  let privateKey = process.env.VAPID_PRIVATE_KEY || getSetting(db, 'vapid_private');
  if (!publicKey || !privateKey) {
    const keys = webpush.generateVAPIDKeys();
    publicKey = keys.publicKey;
    privateKey = keys.privateKey;
    setSetting(db, 'vapid_public', publicKey);
    setSetting(db, 'vapid_private', privateKey);
  }
  return { publicKey, privateKey };
}

export function configureWebPush(db) {
  const keys = getVapid(db);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:familia@appcasa.local', keys.publicKey, keys.privateKey);
  return keys.publicKey;
}

export const DEFAULT_NOTIFY_PREFS = {
  reminder: true,
  special: true,
  cheer: true,
  weekly: true,
};

export function parseNotifyPrefs(raw) {
  let obj = {};
  if (raw && typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { obj = {}; }
  } else if (raw && typeof raw === 'object') {
    obj = raw;
  }
  return {
    reminder: obj.reminder !== undefined ? !!obj.reminder : DEFAULT_NOTIFY_PREFS.reminder,
    special: obj.special !== undefined ? !!obj.special : DEFAULT_NOTIFY_PREFS.special,
    cheer: obj.cheer !== undefined ? !!obj.cheer : DEFAULT_NOTIFY_PREFS.cheer,
    weekly: obj.weekly !== undefined ? !!obj.weekly : DEFAULT_NOTIFY_PREFS.weekly,
  };
}

export function getNotifyPrefs(db, userId) {
  const row = db.prepare('SELECT notify_prefs FROM users WHERE id = ?').get(userId);
  return parseNotifyPrefs(row ? row.notify_prefs : '{}');
}

export async function sendToUser(db, userId, payload) {
  const subs = db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?').all(userId);
  if (!subs.length) return [];
  configureWebPush(db);
  const results = [];
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 3600 },
      );
      results.push({ endpoint: s.endpoint, ok: true });
    } catch (err) {
      const status = err && err.statusCode;
      results.push({ endpoint: s.endpoint, ok: false, status });
      if (status === 404 || status === 410) {
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(s.endpoint);
      }
    }
  }
  return results;
}

export async function notifyUser(db, userId, category, payload) {
  try {
    if (category) {
      const prefs = getNotifyPrefs(db, userId);
      if (!prefs[category]) return [];
    }
    return await sendToUser(db, userId, payload);
  } catch (err) {
    console.error('[push]', err.message);
    return [];
  }
}

export async function notifyChildren(db, category, payload, { excludeUserId = null } = {}) {
  const users = db.prepare("SELECT id FROM users WHERE (role = 'child' OR earns = 1) AND active = 1").all();
  for (const u of users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    await notifyUser(db, u.id, category, payload);
  }
}

export async function notifyAdmins(db, category, payload, { excludeUserId = null } = {}) {
  const users = db.prepare("SELECT id FROM users WHERE role = 'admin' AND active = 1").all();
  for (const u of users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    await notifyUser(db, u.id, category, payload);
  }
}

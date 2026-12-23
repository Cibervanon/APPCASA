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

export async function sendToUser(db, userId, payload) {
  const subs = db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?').all(userId);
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

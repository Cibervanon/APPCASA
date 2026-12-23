import express from 'express';
import { badRequest, requireString } from '../http.js';
import { requireAuth } from '../auth.js';
import { configureWebPush, sendToUser } from '../push.js';
import { nowIso } from '../util.js';

export function pushRoutes(db) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/key', (req, res) => {
    const publicKey = configureWebPush(db);
    res.json({ publicKey });
  });

  router.post('/subscribe', (req, res) => {
    const sub = req.body && req.body.subscription;
    if (!sub || typeof sub !== 'object') throw badRequest('Suscripción no válida');
    const endpoint = requireString(sub.endpoint, 'endpoint', { min: 10, max: 1000 });
    const keys = sub.keys || {};
    const p256dh = requireString(keys.p256dh, 'p256dh', { min: 10, max: 500 });
    const auth = requireString(keys.auth, 'auth', { min: 8, max: 200 });
    db.prepare(
      `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    ).run(endpoint, req.user.id, p256dh, auth, nowIso());
    res.json({ ok: true });
  });

  router.post('/unsubscribe', (req, res) => {
    const endpoint = requireString(req.body && req.body.endpoint, 'endpoint', { min: 10, max: 1000 });
    db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').run(endpoint, req.user.id);
    res.json({ ok: true });
  });

  router.post('/test', async (req, res) => {
    configureWebPush(db);
    const results = await sendToUser(db, req.user.id, {
      title: 'Notificaciones activadas 🔔',
      body: 'Así te avisaremos si aún no has marcado tus tareas.',
      url: '/',
      tag: 'prueba',
    });
    res.json({ sent: results.filter((r) => r.ok).length, total: results.length });
  });

  return router;
}

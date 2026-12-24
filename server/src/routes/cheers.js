import express from 'express';
import { badRequest, notFound, requireInt, requireString } from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { logAudit } from '../audit.js';
import { notifyUser } from '../push.js';
import { nowIso } from '../util.js';

const ALLOWED_EMOJIS = new Set(['👍', '👏', '❤️', '⭐', '💪', '🎉', '🔥', '🙌']);

export function cheersRoutes(db) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const unread = db
      .prepare(
        `SELECT c.id, c.from_user_id AS fromUserId, u.name AS fromName, u.avatar AS fromAvatar,
                c.to_user_id AS toUserId, c.emoji, c.label, c.created_at AS createdAt, c.seen_at AS seenAt
         FROM cheers c
         JOIN users u ON u.id = c.from_user_id
         WHERE c.to_user_id = ? AND c.seen_at IS NULL
         ORDER BY c.id DESC LIMIT 20`,
      )
      .all(req.user.id);
    res.json({ unread });
  });

  router.post('/', requireAdmin, async (req, res) => {
    const body = req.body || {};
    const toUserId = requireInt(body.toUserId, 'La persona', { min: 1 });
    const emoji = requireString(body.emoji, 'El ánimo', { min: 1, max: 12 });
    if (!ALLOWED_EMOJIS.has(emoji)) throw badRequest('Elige uno de los ánimos disponibles');
    const label = body.label !== undefined ? requireString(String(body.label), 'El mensaje', { min: 0, max: 40 }) : '';

    const target = db.prepare('SELECT id, name, active FROM users WHERE id = ?').get(toUserId);
    if (!target || !target.active) throw notFound('Esa persona no existe o no está activa');

    const now = nowIso();
    const info = db
      .prepare('INSERT INTO cheers (from_user_id, to_user_id, emoji, label, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(req.user.id, toUserId, emoji, label, now);
    const cheerId = Number(info.lastInsertRowid);

    logAudit(db, req.user.id, 'cheer.send', 'cheer', cheerId, `${req.user.name} envió un ánimo (${emoji}${label ? ` ${label}` : ''}) a ${target.name}`);

    void notifyUser(db, toUserId, 'cheer', {
      title: `${req.user.name} te envía ${emoji}`,
      body: label || '¡Sigue así, lo estás haciendo genial!',
      url: '/',
      tag: `animo-${cheerId}`,
    });

    res.status(201).json({
      id: cheerId,
      fromUserId: req.user.id,
      fromName: req.user.name,
      toUserId,
      emoji,
      label,
      createdAt: now,
      seenAt: null,
    });
  });

  router.post('/seen', (req, res) => {
    const ids = req.body && req.body.ids;
    const now = nowIso();
    if (Array.isArray(ids) && ids.length) {
      const upd = db.prepare('UPDATE cheers SET seen_at = ? WHERE id = ? AND to_user_id = ? AND seen_at IS NULL');
      for (const rawId of ids) {
        const id = Number(rawId);
        if (Number.isInteger(id) && id > 0) upd.run(now, id, req.user.id);
      }
    } else {
      db.prepare('UPDATE cheers SET seen_at = ? WHERE to_user_id = ? AND seen_at IS NULL').run(now, req.user.id);
    }
    res.json({ ok: true });
  });

  return router;
}

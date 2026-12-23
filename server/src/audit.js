import { nowIso } from './util.js';

export function logAudit(db, userId, action, entity, entityId, summary, details = null) {
  try {
    db.prepare(
      'INSERT INTO audit_log (user_id, action, entity, entity_id, summary, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(
      userId ?? null,
      action,
      entity,
      entityId !== undefined && entityId !== null ? String(entityId) : null,
      summary,
      details ? JSON.stringify(details) : null,
      nowIso(),
    );
  } catch (err) {
    console.error('[audit]', err.message);
  }
}

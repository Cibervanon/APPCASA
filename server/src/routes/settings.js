import express from 'express';
import {
  badRequest, requireBool, requireInt, requireString,
} from '../http.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { getBoolSetting, getSetting, setSetting, tx } from '../db.js';
import { backupDir, runBackup } from '../backup.js';
import { logAudit } from '../audit.js';
import { getTimezone } from '../views.js';
import { isDateStr, nowIso, zonedNow } from '../util.js';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function settingsView(db) {
  return {
    familyName: getSetting(db, 'family_name', 'Nuestra casa'),
    timezone: getTimezone(db),
    reminderTime: getSetting(db, 'reminder_time', '20:00'),
    remindersEnabled: getBoolSetting(db, 'reminders_enabled', true),
    weeklyReminderEnabled: getBoolSetting(db, 'weekly_reminder_enabled', true),
    weeklyReminderTime: getSetting(db, 'weekly_reminder_time', '19:00'),
    specialNotifyEnabled: getBoolSetting(db, 'special_notify_enabled', true),
    backupsEnabled: getBoolSetting(db, 'backups_enabled', true),
    vacation: {
      from: getSetting(db, 'vacation_from', '') || '',
      to: getSetting(db, 'vacation_to', '') || '',
    },
    backup: {
      lastDate: getSetting(db, 'last_backup_date') || null,
      lastAt: getSetting(db, 'last_backup_at') || null,
    },
  };
}

export function settingsRoutes(db, cfg) {
  const router = express.Router();

  router.get('/settings', requireAuth, (req, res) => {
    res.json({ ...settingsView(db), isAdmin: req.user.role === 'admin', version: cfg.version });
  });

  router.patch('/settings', requireAdmin, (req, res) => {
    const body = req.body || {};
    const changes = [];

    if (body.familyName !== undefined) {
      const v = requireString(body.familyName, 'El nombre de la familia', { min: 1, max: 40 });
      setSetting(db, 'family_name', v); changes.push('nombre de familia');
    }
    if (body.reminderTime !== undefined) {
      if (typeof body.reminderTime !== 'string' || !TIME_RE.test(body.reminderTime)) throw badRequest('La hora del recordatorio no es válida');
      setSetting(db, 'reminder_time', body.reminderTime); changes.push('hora del recordatorio');
    }
    if (body.remindersEnabled !== undefined) {
      setSetting(db, 'reminders_enabled', requireBool(body.remindersEnabled, 'recordatorios') ? '1' : '0'); changes.push('recordatorios');
    }
    if (body.weeklyReminderEnabled !== undefined) {
      setSetting(db, 'weekly_reminder_enabled', requireBool(body.weeklyReminderEnabled, 'aviso semanal') ? '1' : '0'); changes.push('aviso semanal');
    }
    if (body.weeklyReminderTime !== undefined) {
      if (typeof body.weeklyReminderTime !== 'string' || !TIME_RE.test(body.weeklyReminderTime)) throw badRequest('La hora del aviso semanal no es válida');
      setSetting(db, 'weekly_reminder_time', body.weeklyReminderTime); changes.push('hora del aviso semanal');
    }
    if (body.specialNotifyEnabled !== undefined) {
      setSetting(db, 'special_notify_enabled', requireBool(body.specialNotifyEnabled, 'avisos de tareas especiales') ? '1' : '0'); changes.push('avisos de tareas especiales');
    }
    if (body.backupsEnabled !== undefined) {
      setSetting(db, 'backups_enabled', requireBool(body.backupsEnabled, 'copias') ? '1' : '0'); changes.push('copias de seguridad');
    }
    if (body.vacationFrom !== undefined || body.vacationTo !== undefined) {
      const from = body.vacationFrom !== undefined ? body.vacationFrom : getSetting(db, 'vacation_from', '');
      const to = body.vacationTo !== undefined ? body.vacationTo : getSetting(db, 'vacation_to', '');
      const f = from === null ? '' : String(from);
      const t = to === null ? '' : String(to);
      if (f === '' || t === '') {
        setSetting(db, 'vacation_from', '');
        setSetting(db, 'vacation_to', '');
      } else {
        if (!isDateStr(f) || !isDateStr(t)) throw badRequest('Las fechas de vacaciones no son válidas');
        if (f > t) throw badRequest('La fecha de inicio debe ser anterior o igual a la de fin');
        setSetting(db, 'vacation_from', f);
        setSetting(db, 'vacation_to', t);
      }
      changes.push('modo vacaciones');
    }
    if (changes.length) {
      logAudit(db, req.user.id, 'settings.update', 'settings', null, `${req.user.name} cambió ajustes: ${changes.join(', ')}`);
    }
    res.json({ ...settingsView(db), isAdmin: true, version: cfg.version });
  });

  router.post('/backup', requireAdmin, (req, res) => {
    const today = zonedNow(getTimezone(db)).date;
    const result = runBackup(db, cfg.dataDir, today);
    logAudit(db, req.user.id, 'backup.run', 'settings', null, `${req.user.name} hizo una copia de seguridad manual (${result.file})`);
    res.json({ ...result, dir: backupDir(cfg.dataDir) });
  });

  router.get('/audit', requireAdmin, (req, res) => {
    let limit = 100;
    if (req.query.limit !== undefined) limit = requireInt(req.query.limit, 'limit', { min: 1, max: 300 });
    const rows = db
      .prepare(
        `SELECT a.id, a.action, a.entity, a.entity_id AS entityId, a.summary, a.created_at AS createdAt, u.name AS userName
         FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ?`,
      )
      .all(limit);
    res.json(rows);
  });

  return router;
}

export { tx, nowIso };

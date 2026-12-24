import { getBoolSetting, getSetting, setSetting } from './db.js';
import { runBackup } from './backup.js';
import { vacationInfo } from './stats.js';
import { notifyAdmins, notifyUser } from './push.js';
import { zonedNow } from './util.js';
import { getTimezone } from './views.js';

// Tareas periódicas: copia de seguridad diaria y recordatorios push.
export function startScheduler(db, { dataDir, intervalMs = 15000 } = {}) {
  let running = false;

  async function tick() {
    if (running) return;
    running = true;
    try {
      const tz = getTimezone(db);
      const now = zonedNow(tz);

      if (getBoolSetting(db, 'backups_enabled', true) && now.time >= '03:00' && getSetting(db, 'last_backup_date') !== now.date) {
        try {
          runBackup(db, dataDir, now.date);
        } catch (err) {
          console.error('[backup]', err.message);
        }
      }

      if (getBoolSetting(db, 'reminders_enabled', true)) {
        const time = getSetting(db, 'reminder_time', '20:00');
        if (now.time >= time && getSetting(db, 'last_reminder_date') !== now.date) {
          setSetting(db, 'last_reminder_date', now.date);
          if (!vacationInfo(db, now.date).active) {
            const kids = db.prepare("SELECT id, name FROM users WHERE role = 'child' AND active = 1").all();
            for (const kid of kids) {
              const done = db.prepare('SELECT 1 AS x FROM entries WHERE user_id = ? AND date = ? LIMIT 1').get(kid.id, now.date);
              if (done) continue;
              await notifyUser(db, kid.id, 'reminder', {
                title: `¡Hola, ${kid.name}! 👋`,
                body: 'Aún no has marcado ninguna tarea hoy. ¡Entra y apunta lo que hayas hecho!',
                url: '/',
                tag: `recordatorio-${now.date}`,
              });
            }
          }
        }
      }

      // Aviso dominical para administradores cuando hay tareas semanales activas pendientes de revisar.
      if (now.weekday === 0 && getBoolSetting(db, 'weekly_reminder_enabled', true)) {
        const wTime = getSetting(db, 'weekly_reminder_time', '19:00');
        if (now.time >= wTime && getSetting(db, 'last_weekly_reminder_date') !== now.date) {
          setSetting(db, 'last_weekly_reminder_date', now.date);
          if (!vacationInfo(db, now.date).active) {
            const weeklyCount = db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE frequency = 'weekly' AND active = 1 AND deleted_at IS NULL").get().c;
            if (weeklyCount > 0) {
              await notifyAdmins(db, 'weekly', {
                title: 'Revisión semanal pendiente 📋',
                body: `Es domingo: revisa si se han cumplido las ${weeklyCount === 1 ? 'tarea semanal' : `${weeklyCount} tareas semanales`}.`,
                url: '/',
                tag: `semanal-${now.date}`,
              });
            }
          }
        }
      }
    } catch (err) {
      console.error('[scheduler]', err.message);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  setTimeout(tick, 2000).unref?.();
  return () => clearInterval(timer);
}

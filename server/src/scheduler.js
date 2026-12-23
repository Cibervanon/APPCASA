import { getBoolSetting, getSetting, setSetting } from './db.js';
import { runBackup } from './backup.js';
import { vacationInfo } from './stats.js';
import { sendToUser } from './push.js';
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
        if (now.time === time && getSetting(db, 'last_reminder_date') !== now.date) {
          setSetting(db, 'last_reminder_date', now.date);
          if (!vacationInfo(db, now.date).active) {
            const kids = db.prepare("SELECT id, name FROM users WHERE role = 'child' AND active = 1").all();
            for (const kid of kids) {
              const done = db.prepare('SELECT 1 AS x FROM entries WHERE user_id = ? AND date = ? LIMIT 1').get(kid.id, now.date);
              if (done) continue;
              const hasSubs = db.prepare('SELECT 1 AS x FROM push_subscriptions WHERE user_id = ? LIMIT 1').get(kid.id);
              if (!hasSubs) continue;
              try {
                await sendToUser(db, kid.id, {
                  title: `¡Hola, ${kid.name}! 👋`,
                  body: 'Aún no has marcado ninguna tarea hoy. ¡Entra y apunta lo que hayas hecho!',
                  url: '/',
                  tag: `recordatorio-${now.date}`,
                });
              } catch (err) {
                console.error('[push]', err.message);
              }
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

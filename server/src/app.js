import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ApiError } from './http.js';
import { readVersion } from './config.js';
import { authMiddleware, publicUser, requireAuth } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { taskRoutes } from './routes/tasks.js';
import { entryRoutes } from './routes/entries.js';
import { monthRoutes } from './routes/months.js';
import { moneyRoutes } from './routes/money.js';
import { settingsRoutes } from './routes/settings.js';
import { exportRoutes } from './routes/export.js';
import { pushRoutes } from './routes/push.js';
import { cheersRoutes } from './routes/cheers.js';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function createApp({ db, cfg }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('json spaces', 0);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Content-Security-Policy', CSP);
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  // Defensa básica contra CSRF: si el navegador envía Origin, debe coincidir con el host.
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const origin = req.headers.origin;
    if (origin) {
      let originHost = '';
      try { originHost = new URL(origin).host; } catch { originHost = ''; }
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (originHost && host && originHost !== host) return res.status(403).json({ error: 'Origen no permitido' });
    }
    next();
  });

  app.use(authMiddleware(db));

  // Se lee en cada petición para que una nueva compilación se detecte sin reiniciar.
  app.get('/api/version', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readVersion(cfg.webDir, cfg.version));
  });

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, name: 'appcasa', version: readVersion(cfg.webDir, cfg.version).version });
  });

  app.use('/api/auth', authRoutes(db));
  app.use('/api/users', userRoutes(db));
  app.use('/api/tasks', taskRoutes(db));
  app.use('/api/entries', entryRoutes(db));
  app.use('/api/push', pushRoutes(db));
  app.use('/api/cheers', cheersRoutes(db));
  app.use('/api', monthRoutes(db));
  app.use('/api', moneyRoutes(db));
  app.use('/api', settingsRoutes(db, cfg));
  app.use('/api', exportRoutes(db));

  app.get('/api/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  // Archivos estáticos de la interfaz web.
  const webDir = cfg.webDir;
  if (fs.existsSync(webDir)) {
    app.use(
      express.static(webDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
  }

  // Cualquier otra ruta GET muestra la app (navegación del lado del cliente).
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) return next();
    const indexFile = path.join(webDir, 'index.html');
    if (!fs.existsSync(indexFile)) {
      return res.status(503).type('text/plain').send('La interfaz web no está compilada. Ejecuta "npm run build" o usa la imagen Docker.');
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });

  // Manejo central de errores.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError || (err && err.status)) {
      return res.status(err.status || 400).json({ error: err.message || 'Error' });
    }
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos no válidos' });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande' });
    console.error('[error]', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

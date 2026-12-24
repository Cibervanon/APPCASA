# Desarrollo

Todo lo necesario para entender, cambiar y probar AppCasa.

## Tecnologías

| Capa | Tecnología | Por qué |
|---|---|---|
| Servidor | **Node.js 24** (ESM), **Express 5** | Moderno, ligero y con SQLite integrado (`node:sqlite`), sin compilación nativa |
| Base de datos | **SQLite** en un solo archivo (`casa.db`) | Cero administración, copias triviales, ideal para un NAS doméstico |
| Notificaciones | **web-push** (VAPID) | Estándar de los navegadores; sin cuentas de terceros |
| Web | **React 19**, **React Router 7**, **TypeScript 7**, **Vite 8** | Rápido, tipado y con una PWA propia sin dependencias pesadas |
| Estilos | CSS propio con variables | Aspecto tipo Apple (claro y oscuro), sin librerías |
| Service Worker | `web/sw.template.js` inyectado en la compilación | Caché de la app, cola sin conexión, push y aviso de versión nueva |
| Pruebas | `node --test` (integración) + Playwright (humo manual, no está en el repo) | El servidor se prueba sin navegador |
| Empaquetado | Docker multi-etapa + GitHub Actions | Una imagen para el NAS; publicación automática en `ghcr.io` |

No hay dependencias nativas en el servidor: `node:sqlite` viene dentro de Node 24. Por eso la imagen Docker es pequeña y funciona igual en `node:24-alpine`.

## Estructura

```text
server/
  src/
    index.js        Arranque HTTP y parada ordenada
    app.js          Aplicación Express: seguridad, rutas, archivos estáticos, SPA
    config.js       Variables de entorno, rutas, versión (lee web/dist/version.json)
    db.js           Esquema, migraciones ligeras y utilidades SQLite
    auth.js         Sesiones, cookies, hash scrypt, middlewares requireAuth/requireAdmin
    http.js         Errores de API y validadores de entrada
    util.js         Fechas por zona horaria, importes en céntimos, formato
    ledger.js       Cálculo de ganado, saldos, pagos, cierres, vistas mensuales
    stats.js        Rachas, logros e historial anual
    views.js        Vistas de usuarios/tareas/mes y ajustes (zona horaria)
    scheduler.js    Tareas programadas: copia diaria y recordatorios push
    push.js         Claves VAPID, suscripciones y envío de avisos
    backup.js       Copias consistentes de SQLite (API de backup en línea)
    audit.js        Registro de actividad
    routes/         auth, users, tasks, entries, months, money, settings, export, push, cheers
  scripts/
    seed-demo.mjs         Datos de demostración (npm run demo)
    reset-password.mjs    Restablecer contraseña/PIN desde el NAS
  test/
    api.test.js           Pruebas de integración
web/
  index.html, public/     Página base, manifest e iconos
  sw.template.js          Service Worker (se copia a dist/sw.js con la versión)
  vite.config.ts          Compilación, versión/buildId, plugin que genera sw.js y version.json
  src/
    main.tsx, App.tsx     Arranque, rutas y navegación (móvil y escritorio)
    state.tsx             Contextos: tema, avisos, sesión y actualizaciones
    api.ts                Cliente HTTP (JSON, cookie same-origin, descargas)
    offline.ts            Cola de cambios sin conexión (IndexedDB/localStorage)
    pwa.ts                Registro del Service Worker y actualizaciones
    pages/                Setup, Login, Home, Month, Money, Goals, Tasks, Family, Settings, Print
    components/           ui.tsx (hojas, diálogos, interruptores…) e icons.tsx
    avatars.ts            Personajes (avatares) compartidos por «Mi perfil» y «Familia»
    styles.css            Diseño tipo Apple (variables, móvil primero, escritorio, impresión)
scripts/
  generate-icons.mjs      Genera los PNG de los iconos a partir del SVG
  screenshots.mjs         Datos demo → capturas reales con Chrome
android/                  App Android del widget (Java + Gradle, sin dependencias externas)
  keystore/               Clave fija de firma (appcasa-widget.p12) y su README
  app/build.gradle.kts    Versión, SDK y firma de release
  app/src/main/           Manifiesto, ConfigActivity, WidgetProvider, WidgetRenderer, recursos
  gradlew                 Gradle 8.14.3 (wrapper)
funcionalidades.html      Página HTML con todas las funcionalidades (autocontenida)
```

## Puesta en marcha para desarrollar

Requisitos: Node 24 y npm.

```bash
npm run setup          # instala raíz (herramientas), servidor y web
npm run build          # compila la web en web/dist
npm test               # pruebas de integración
npm run demo           # crea data-demo/ con una familia de ejemplo
DATA_DIR=data-demo npm start
```

- En Windows Git Bash: `DATA_DIR=data-demo npm start`. En PowerShell: `$env:DATA_DIR="data-demo"; npm start`.
- `npm start` sirve la web compilada (`web/dist`) y la API en `http://127.0.0.1:8080`.
- Para desarrollo con recarga en caliente de la web: `npm --prefix web run dev` (Vite en el puerto 5173 con proxy a la API). Consulta `web/vite.config.ts`.
- `npm run icons` regenera los iconos PNG a partir de `web/public/favicon.svg`.
- `npm run screenshots` (con el servidor demo en marcha en `BASE_URL`) regenera las capturas.

### Variables de entorno

| Variable | Por defecto | Uso |
|---|---|---|
| `HOST` | `127.0.0.1` | Interfaz de escucha. En Docker: `0.0.0.0` |
| `PORT` | `8080` | Puerto HTTP |
| `DATA_DIR` | `./data` | Carpeta de `casa.db` y `backups/` |
| `WEB_DIR` | `./web/dist` | Web compilada |
| `TZ` / `APP_TZ` | `Europe/Madrid` | Zona horaria para «hoy», cierres y recordatorios |
| `COOKIE_SECURE` | vacío | `1` fuerza `Secure` en la cookie (proxy HTTPS) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | se generan solas | Claves de notificaciones push |
| `BUILD_ID` | `local` | Identificador de compilación (lo pone CI con el SHA del commit) |

## Modelo de datos

Tablas principales (SQLite, claves foráneas activas, WAL):

- `settings` — pares clave/valor: nombre de familia, zona horaria, hora de recordatorio, vacaciones, última copia, claves VAPID.
- `users` — `role` (`admin` | `child`), `name`, `color`, `avatar`, `active`, `password_hash` (admins) o `pin_hash` (hijos), `created_at`. Una cuenta solo se elimina si no tiene historial; si lo tiene, el servidor obliga a desactivarla (así nunca se pierden datos).
- `sessions` — hash del token, usuario, caducidad deslizante de 90 días.
- `tasks` — nombre, icono, tarifa actual en céntimos, `active`, orden, borrado lógico; `frequency` (`daily` | `weekly` | `special`), `subtasks` (JSON con hasta 12 textos) y `special_date`.
- `entries` — una fila por `(user_id, task_id, date)` con `count` (1..20) y `rate_cents` (tarifa congelada en el momento de marcar). Índices por fecha y tarea. Las subtareas no crean filas extra: al completarse la última se crea/mantiene una entrada con `count = 1`.
- `entry_subtasks` — progreso de subtareas por `(user_id, task_id, date)` sin afectar a `entries` ni a rachas hasta completar todas.
- `weekly_reviews` — revisión semanal `(user_id, task_id, week_start)` con `sunday_date`, `status` (`pending` | `done` | `missed`), `rate_cents` y quién/cuándo la revisó. Se contabiliza en el mes de `sunday_date`.
- `cheers` — ánimos de administradores a hijos (`from_user_id`, `to_user_id`, `emoji`, `label`, `seen_at`).
- `notify_prefs` (en `users`) — preferencias de aviso por persona en JSON.
- `entry_ops` — idempotencia: cada operación offline lleva un `opId` único; si se reenvía, no se aplica dos veces.
- `months` — estado (`open` | `closed`) y `snapshot` JSON del resumen al cerrar.
- `payments` — pagos (importe, fecha, nota, quién lo creó).
- `adjustments` — bonificaciones/descuentos firmados (− o +) con motivo.
- `goals` — metas de ahorro por hijo (nombre, icono, objetivo en céntimos).
- `push_subscriptions` — suscripción de cada navegador (endpoint y claves).
- `audit_log` — quién hizo qué y cuándo.

**Reglas de negocio clave:**

- Importes siempre en **céntimos enteros** (sin errores de coma flotante).
- El saldo de un hijo es `ganado + ajustes − pagado`; las metas se muestran contra el pendiente.
- Un mes cerrado no admite cambios de días ni de tarifas. Reabrirlo lo permite y volver a cerrarlo regenera la foto.
- Cambiar la tarifa de una tarea no altera lo ya marcado salvo que se pida `applyToOpenMonths` (solo meses abiertos).
- Los hijos solo pueden marcar sus propias entradas y en fechas a ±1 día de hoy (zona horaria de la familia). Los administradores pueden editar cualquier día de un mes abierto.
- Borrar una tarea es lógico (`deleted_at`): desaparece de la app pero las marcas antiguas se conservan. Una cuenta solo se elimina si no tiene historial; si tiene, se desactiva.
- Rachas y logros se calculan al vuelo; las vacaciones no rompen rachas.

## API HTTP (resumen)

Todas las rutas van bajo `/api`. Las que modifican datos exigen cuerpo JSON y que el `Origin`, si existe, coincida con el host; la autenticación va por cookie de sesión `HttpOnly` + `SameSite=Lax`.

**Públicas**

- `GET /api/health` — estado para Docker.
- `GET /api/version` — `{ version, buildId }` leído de `web/dist/version.json` en cada petición.
- `GET /api/auth/status` — si ya hay familia configurada, y usuario de la sesión si la hay.
- `GET /api/auth/accounts` — cuentas activas para la pantalla de entrar (nombre, avatar, rol).
- `POST /api/auth/setup` — asistente inicial (nombre de familia + dos administradores).
- `POST /api/auth/login` — con contraseña (admin) o PIN (hijo). Límite de intentos.
- `GET /api/push/key` — clave pública VAPID.

**Sesión iniciada**

- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/password` (admin)
- `PATCH /api/auth/profile` — cambia el propio personaje (`avatar`) y `color`; ignora rol o nombre
- `POST /api/auth/pin` — (hijo) cambia su PIN pidiendo el actual; cierra las demás sesiones
- `GET /api/home` — resumen del día (tareas, marcas de hoy, racha, importe).
- `POST /api/entries/increment` — `{ taskId, date, delta: ±1, opId }`; idempotente. No admite tareas semanales.
- `POST /api/entries/subtask` — `{ taskId, date, subtask, done }`; al completar la última subtarea crea la entrada ×1.
- `POST /api/entries/weekly` — (admin) `{ userId, taskId, weekStart, status }`; se paga en el mes del domingo.
- `PUT /api/entries/day` — (admin) edita cantidades de un hijo en un día.
- `GET /api/cheers`, `POST /api/cheers` (admin), `POST /api/cheers/seen` — ánimos de padres.
- `GET /api/push/prefs`, `PATCH /api/push/prefs` — preferencias de notificaciones por usuario.
- `GET /api/month?year=&month=`, `GET /api/achievements`, `GET /api/history`
- `GET /api/money?year=`, `GET /api/goals`, `POST/PATCH/DELETE /api/goals…`
- `GET /api/settings`, `PATCH /api/settings` (admin)
- `GET /api/export/csv?year=&month=` — CSV con BOM para Excel.
- `POST /api/push/subscribe`, `POST /api/push/unsubscribe`, `POST /api/push/test`
- `GET /api/tasks`

**Administradores**

- `POST/PATCH/DELETE /api/tasks…`, `POST /api/tasks/reorder`
- `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id`
- `POST /api/month/close`, `POST /api/month/reopen`
- `POST /api/payments`, `DELETE /api/payments/:id`
- `POST /api/adjustments`, `DELETE /api/adjustments/:id`
- `POST /api/backup`, `GET /api/audit?limit=`

Errores uniformes: `{ error: "mensaje en español" }` con código HTTP 400/401/403/404/409/429.

## PWA y actualizaciones

- `web/vite.config.ts` calcula un `buildId` único (`versión-fecha/hash`) y escribe `dist/version.json` y `dist/sw.js` a partir de `sw.template.js`, con la lista de archivos a precachear.
- El Service Worker sirve la app desde caché (modo sin conexión), guarda los cambios de tareas en una cola (`offline.ts`) y los reenvía al volver la red usando `opId` para no duplicar.
- `GET /api/version` se lee del disco en cada petición: al publicar una versión nueva en el NAS (misma carpeta `web/dist`), la app abierta lo detecta sin reiniciar el contenedor.
- En **Ajustes → Buscar actualizaciones**: `reg.update()` fuerza la comprobación; si hay un SW en espera, aparece «Actualizar ahora», se envía `SKIP_WAITING`, el SW nuevo activa y la página se recarga una vez con los archivos nuevos. También se comprueba al abrir la app y al volver a primer plano.
- `sw.js` se sirve desde la raíz, así que su alcance cubre toda la app; los archivos de `assets/` llevan caché inmutable de un año e `index.html` se sirve con `no-cache`.

## Pruebas

```bash
npm test
```

`server/test/api.test.js` levanta la app real sobre una carpeta temporal y un puerto libre, y cubre:

1. **Configuración inicial, tareas por defecto y permisos:** asistente, login de administrador e hijo, tarifas de serie (Lavadora 4 €, Lavavajillas 3 €, Limpieza del suelo 4 €), marcas, idempotencia por `opId` y bloqueo de acciones de administrador para los hijos.
2. **Tarifas, cierre de mes, pagos, ajustes, metas y exportación:** cambio de tarifa con y sin aplicación al mes abierto, foto fija del mes cerrado, reapertura, pagos, ajustes, metas, logros, CSV, historial anual y borrado de pagos.
3. **Modo vacaciones, ajustes y versión:** validación de fechas, clave push, copia manual, auditoría, tarea eliminada que conserva el historial y cuenta desactivada que ya no puede entrar.

`server/test/many-users.test.js` añade dos pruebas de **familia numerosa**:

4. **Permisos, PIN, perfil, cuentas y límites:** 5 hijos y 3 administradores; cada hijo entra con su PIN y solo marca lo suyo; los hijos no pueden administrar; metas propias frente a las del hermano; cambio de PIN propio (errores, sesiones cerradas, PIN viejo rechazado); cambio de perfil; cuentas pausadas, reactivadas y eliminadas; 12 marcas simultáneas; tope de 20; límite de 8 intentos (también al probar el PIN actual); auditoría.
5. **Totales y saldos de 6 hijos:** marcas variadas, pagos, ajustes, metas, logros, cierre con foto fija, reapertura y cambio de tarifa sin aplicar al pasado.

Además se hicieron comprobaciones manuales con Chrome real (Playwright, no incluidas en el repo): instalación de la PWA, modo sin conexión con cola, actualización de versión y capturas. El script de capturas `scripts/screenshots.mjs` también falla si el navegador registra errores durante el recorrido.

## Capturas

`scripts/screenshots.mjs` usa los datos de `npm run demo` (familia «Nuestra casa», noviembre de 2026 cerrado y diciembre de 2026 en curso):

```bash
npm run demo
DATA_DIR=data-demo PORT=8090 HOST=127.0.0.1 npm start     # en otra terminal
BASE_URL=http://127.0.0.1:8090 npm run screenshots
```

Genera 18 PNG en `screenshots/` (incluye «Mi perfil» y «Cambiar mi PIN»): móvil a tamaño de pantalla 390×844 a 2x (todas 780×1688, sin capturas de página completa de distinta altura) y escritorio 1280×860 a 1x, en temas claro y oscuro. Requiere Chrome instalado y `playwright-core` (dependencia de desarrollo de la raíz).

## Docker

- `Dockerfile`: etapa `web` (npm ci + build) → etapa `server-deps` (npm ci --omit=dev) → imagen final `node:24-alpine` con `HOST=0.0.0.0`, volumen `/data` y healthcheck contra `/api/health`.
- `docker-entrypoint.sh`: el contenedor arranca como root solo para crear `/data`, cambiar su propietario a `node` (la carpeta del NAS suele ser de otro usuario) y comprobar que se puede escribir; después baja a `node` con `su-exec` y lanza el servidor. Si no se puede cambiar el propietario (por ejemplo, en un recurso de red), arranca como root. Así se evita `Error: unable to open database file`.
- `.github/workflows/docker-publish.yml`: en cada push a `main` o etiqueta `v*` construye para `linux/amd64` y publica `ghcr.io/<usuario>/<repo>:latest` y `:<sha>`, con `BUILD_ID=<sha>`.
- `docker-compose.yml` construye en local; `docker-compose.ghcr.yml` usa la imagen publicada; `docker-compose.tailscale.yml` añade HTTPS con Tailscale. Los dos últimos incluyen Watchtower (actualización nocturna a las 04:00 solo del contenedor `appcasa`) y `pull_policy: always`.
- `.github/workflows/android-widget.yml` construye el APK del widget Android y lo publica en Releases con etiquetas `widget-v*`.

## App Android del widget

- Proyecto Gradle independiente en `android/` con Java 17, `compileSdk 35`, `minSdk 26` y `targetSdk 34`. Usa solo la API de Android (`RemoteViews`, `HttpURLConnection`, `org.json`), sin AndroidX ni librerías externas.
- `ConfigActivity` pide la dirección del NAS, lista las cuentas con `GET /api/auth/accounts`, inicia sesión con `POST /api/auth/login`, guarda la cookie `casa_session` y el nombre de la familia (`GET /api/auth/me`) en `SharedPreferences` privadas y lanza una actualización de los widgets.
- `CasaWidgetProvider` recibe `APPWIDGET_UPDATE`, `APPWIDGET_OPTIONS_CHANGED` y la acción `ACTION_REFRESH`; usa `goAsync()` y un hilo para llamar a `GET /api/home` una sola vez y repintar todos los widgets.
- `WidgetRenderer` decide el tamaño con las opciones del launcher (vertical: `MIN_WIDTH` y `MAX_HEIGHT`; horizontal: `MAX_WIDTH` y `MIN_HEIGHT`). Si el ancho es 230 dp o más usa el diseño grande; si no, el pequeño. El número de filas visibles se calcula con el alto. Si la cuenta es administradora pinta el resumen de toda la familia; si es hijo/a pinta solo su resumen y sus tareas. Guarda el último JSON como caché para mostrarlo sin conexión.
- Compilar: `cd android && ./gradlew :app:assembleRelease`. El APK firmado con la clave fija queda en `android/app/build/outputs/apk/release/app-release.apk`. Para desarrollo también sirve `./gradlew :app:assembleDebug` (`android/app/build/outputs/apk/debug/app-debug.apk`, firmado con la clave de depuración local).
- `.github/workflows/android-widget.yml` compila en cada push a `main` y publica el APK en GitHub Releases con las etiquetas `widget-v*` (por ejemplo `widget-v1.0.0`).

## Convenciones y decisiones

- Código y textos de la interfaz **en español**; identificadores en inglés.
- Sin librerías de UI ni de estado: React + CSS propio + contextos.
- Los mensajes de error que ve el usuario están redactados en español y no exponen detalles internos.
- La seguridad se aplica en el servidor; la interfaz solo oculta lo que no toca.
- Los datos de demostración viven en `data-demo/` (ignorada por git); nunca se versionan datos reales.
- Fechas «de hoy» siempre con la zona horaria de la familia (`APP_TZ`, por defecto `Europe/Madrid`), nunca con la del navegador o la del contenedor.

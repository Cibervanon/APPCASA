# Privacidad y seguridad

AppCasa está pensada para funcionar **dentro de casa**. Nadie de fuera puede entrar y los datos no se envían a ninguna empresa: viven en tu NAS de UGREEN.

## 1. Qué datos se guardan y dónde

Todo está en una única base de datos SQLite: `data/casa.db`, en la carpeta del proyecto del NAS. Dentro del contenedor es `/data/casa.db`.

| Dato | Para qué | Dónde |
|---|---|---|
| Nombre de la familia y ajustes (zona horaria, vacaciones, notificaciones) | Personalizar la app | Tabla `settings` |
| Nombre de cada persona, rol (administrador o hijo) y estado (activo/pausado) | Saber quién entra y qué permisos tiene | Tabla `users` |
| Contraseña de administradores y PIN de hijos | Iniciar sesión | `users.password_hash` / `users.pin_hash` (**cifrados**, nunca en claro) |
| Sesiones abiertas (token aleatorio) | Mantener la sesión hasta 90 días sin volver a pedir el PIN | Tabla `sessions` (solo se guarda el hash del token) |
| Tareas, tarifas y su historial de cambios | Calcular propinas y conservar el pasado | Tablas `tasks`, `entries`, `task_rates` |
| Pagos, ajustes (bonificaciones/descuentos) y metas de ahorro | Llevar el dinero y los objetivos | Tablas `payments`, `adjustments`, `goals` |
| Cierres de mes | Que un mes cerrado no cambie aunque se toquen tarifas | Tabla `months` (incluye una foto en JSON del resumen) |
| Registro de actividad | Saber quién cambió qué y cuándo | Tabla `audit_log` |
| Suscripciones a notificaciones push | Avisar a los hijos que quieran | Tabla `push_subscriptions` (dirección del servicio del navegador y claves) |
| Copias de seguridad | Recuperar datos ante un error | `data/backups/casa-AAAAMM-DD.db` |

No se guardan: correo electrónico, teléfono, ubicación, contactos, fotos, publicidad ni identificadores de seguimiento. No hay cookies de terceros ni analítica.

## 2. Cómo se protegen los accesos

- **Sin registro público.** La primera vez que se abre la app, la persona que configura la familia crea los dos administradores. Después, solo un administrador puede crear o borrar cuentas. Si alguien ajeno abre la dirección de la app en casa, solo ve la pantalla de entrar.
- **Contraseñas (administradores):** mínimo 8 caracteres. Se guardan con **scrypt** (función de derivación lenta y con sal aleatoria) y se comparan en tiempo constante. No se puede recuperar la contraseña original, solo restablecerla desde el NAS.
- **PIN (hijos):** exactamente 4 números, también cifrado con scrypt. Es cómodo a propósito: protege de que un hermano entre en la cuenta del otro, no de un atacante con acceso a la red.
- **Sesiones:** cookie `casa_session` marcada `HttpOnly` (el JavaScript de la página no puede leerla), `SameSite=Lax` y `Path=/`. Dura 90 días y se renueva con el uso. Al cerrar sesión, cambiar la contraseña o cambiar el PIN (el propio hijo o un administrador) se cierran las sesiones abiertas correspondientes.
- **Cambios de PIN y perfil:** un hijo solo puede cambiar su PIN pidiendo antes el actual, con el mismo límite de intentos que al entrar. El personaje y el color se pueden cambiar libremente, pero nunca el rol ni el nombre desde el perfil.
- **Límite de intentos:** 8 fallos en 10 minutos por cuenta/dirección → bloqueo temporal de 10 minutos. Frena el probar PINes uno a uno.
- **Permisos comprobados en el servidor:** cada petición a la API comprueba el rol y la propiedad de los datos. Los hijos solo pueden marcar sus tareas en fechas cercanas a hoy (±1 día) y no pueden editar tarifas, pagos ni cuentas. Los administradores pueden editar cualquier día de un mes abierto, pero el servidor se lo impide en meses cerrados y en el registro de actividad queda todo anotado.
- **Protección frente a webs maliciosas (CSRF):** las operaciones que modifican datos tienen que enviar un cuerpo JSON y, si el navegador indica un `Origin`, este debe coincidir con la dirección de la app; el servidor rechaza cualquier otro. Además, la cookie `SameSite=Lax` no viaja en peticiones iniciadas desde otras webs. Un formulario o enlace de una página externa no puede marcar tareas ni cambiar ajustes en tu nombre.
- **Cabeceras de seguridad:** `Content-Security-Policy` estricta (solo scripts propios), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. La app no se puede incrustar en otra web.

## 3. Qué sale del NAS

- **Nada**, salvo que tú lo pidas. La app carga todos sus archivos del propio NAS; no hay fuentes, scripts ni imágenes de terceros.
- **Notificaciones push (opcionales):** para avisar a un móvil, el NAS manda el aviso al servicio de notificaciones que usa ese navegador (Google para Chrome, Apple para iPhone, Mozilla para Firefox). Ese servicio ve el texto del aviso («Francisco, todavía no has marcado ninguna tarea hoy») y la dirección técnica del móvil; AppCasa no le manda nombres de usuario, contraseñas ni el historial. Si no quieres esto, no actives las notificaciones en Ajustes: todo lo demás funciona igual.
- **Enlaces y exportaciones:** el CSV y el PDF se generan en el propio dispositivo/NAS y se descargan como archivo. No se sube nada a la nube para crearlos.
- **Tailscale (si lo usas para HTTPS):** el tráfico de la app viaja cifrado por tu red privada Tailscale (WireGuard). Tailscale no necesita abrir puertos en el router.
- **Actualizaciones:** el botón «Buscar actualizaciones» solo consulta `/api/version` en tu NAS. La app no busca ni descarga nada de internet.

## 4. Copias de seguridad

- **Automáticas:** cada día a las 03:00 (zona horaria `Europe/Madrid` por defecto) se guarda una copia de `casa.db` en `data/backups/`. Se conservan 14 y las más antiguas se borran.
- **Manuales:** antes de hacer cambios grandes (reinstalar el NAS, cambiar de disco) copia la carpeta `docker/appcasa/data` entera a un USB o a otro equipo. En UGOS Pro puedes programar una copia con la app **Backup**.
- **Protección de las copias:** las copias contienen los hashes de las contraseñas y los PIN, y todos los datos de la familia. Guárdalas en un lugar de confianza, como harías con una foto de documentos.

## 5. Recomendaciones para la familia

1. **No publiques la app en internet.** No abras el puerto 8080 en el router. Para usar la app fuera de casa, Tailscale.
2. **HTTPS para todo lo que se pueda.** Por HTTP en la red local la app funciona, pero el PIN y la contraseña viajan sin cifrar dentro de tu Wi-Fi. Con Tailscale (recomendado) o un proxy con certificado, todo va cifrado.
3. **Contraseñas de administrador largas** (8+ caracteres, no la misma del NAS ni del correo). Los PIN de 4 números son para los hijos; cámbialos si hace falta desde **Familia**.
4. **Pausa o borra cuentas que ya no se usen.** Al borrar una cuenta no se pierde el historial: los registros antiguos se conservan. Al pausarla, no puede entrar.
5. **Cierra sesión en dispositivos ajenos.** En **Ajustes** puedes cerrar la sesión actual; si un móvil se pierde, cambia la contraseña o el PIN de esa persona desde el NAS (se cierran todas sus sesiones).
6. **Mantén el NAS actualizado** (UGOS Pro y app Docker). Las actualizaciones de AppCasa se aplican desde el proyecto Docker.
7. **Si el NAS se queda sin acceso a internet**, la app sigue funcionando en casa; solo dejarían de llegar las notificaciones push.

## 6. Límites razonables (para que no haya sorpresas)

- AppCasa está diseñada para una red doméstica de confianza y para una familia. No es un banco: la protección del PIN de 4 números es básica y el encargado de la red doméstica tiene siempre ventaja (podría, por ejemplo, acceder a los archivos del NAS).
- Sin HTTPS no hay aislamiento frente a alguien que espíe la Wi-Fi. Usa Tailscale.
- Las sesiones duran hasta 90 días: un móvil desbloqueado con la app abierta sigue dentro. Cierra sesión o restablece la clave si el dispositivo se pierde.
- El administrador del NAS puede ver la base de datos y las copias. Los hashes de contraseñas/PIN usan scrypt, pero los datos de tareas y propinas están en claro en el archivo `casa.db`.

## 7. Trabajar con datos de demostración

`npm run demo` crea la carpeta `data-demo/` con una familia inventada. Esa carpeta está en `.gitignore`: no se sube a GitHub. Si haces capturas o pruebas para el repositorio, usa siempre datos de demostración, nunca datos reales de tu familia.

## 8. App Android del widget

El widget es una app Android opcional que solo muestra datos; no guarda datos de la familia en el móvil más allá del último resumen recibido.

- Guarda en el almacenamiento privado de la app (`SharedPreferences`) la dirección del NAS, la cookie de sesión `casa_session`, el nombre y rol de la cuenta y el último resumen de `/api/home` (para poder mostrarlo sin conexión).
- No hay copia de seguridad en la nube (`allowBackup=false`); al desinstalar la app se borran esos datos del móvil.
- Solo se conecta a la dirección del NAS que tú escribes. No usa analítica ni servicios de terceros.
- Permite HTTP local para funcionar con `http://IP-DEL-NAS:8080` en la Wi-Fi de casa. Para usarlo fuera de casa, usa Tailscale y la dirección HTTPS.
- El APK se publica en GitHub Releases y está firmado con una clave fija incluida en el propio repositorio (`android/keystore/`), para que las versiones nuevas se instalen encima sin desinstalar. GitHub solo ve las descargas del archivo, como con cualquier release.

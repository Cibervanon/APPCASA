# Instalación paso a paso en el NAS (UGREEN NASync DXP4800 Plus)

Esta guía deja AppCasa funcionando en tu NAS con Docker, accesible desde los móviles y ordenadores de casa. No hace falta saber programar: se copia, se pega y se pulsa **Desplegar**.

> **Antes de empezar, importante:** la app se ha probado a fondo en un ordenador con Chrome y las pruebas automáticas de Docker no se han podido ejecutar en el equipo de desarrollo (no tenía Docker). El NAS DXP4800 Plus es compatible (procesador amd64 y app Docker con proyectos) y los archivos están preparados para él, pero la primera construcción de la imagen ocurre en GitHub, no en tu NAS. Si algo falla, al final hay una sección de problemas frecuentes y los registros del proyecto en la app Docker.

Resumen del recorrido:

1. [Comprobar la imagen en GitHub](#parte-1--comprobar-la-imagen-en-github) (2 minutos, solo la primera vez)
2. [Averiguar la IP del NAS y crear la carpeta](#parte-2--averiguar-la-ip-del-nas-y-crear-la-carpeta)
3. [Crear el proyecto en la app Docker](#parte-3--crear-el-proyecto-en-la-app-docker)
4. [Primer arranque y configuración de la familia](#parte-4--primer-arranque-y-configuración-de-la-familia)
5. [HTTPS con Tailscale](#parte-5--https-con-tailscale-recomendado)
6. [Instalar la app en los móviles](#parte-6--instalar-la-app-en-los-móviles)
7. [Actualizar, copias y contraseñas olvidadas](#parte-7--actualizar-appcasa)
8. [Problemas frecuentes](#parte-9--problemas-frecuentes)

---

## Qué necesitas

- NAS **UGREEN NASync DXP4800 Plus** encendido y conectado a la red de casa.
- **UGOS Pro** con la app **Docker** instalada (Centro de Aplicaciones → Docker). El DXP4800 Plus es compatible.
- Un ordenador conectado a la misma red Wi-Fi o cable (para la configuración inicial).
- Una cuenta de **GitHub** (la del repositorio `Cibervanon/APPCASA`).
- 15 minutos aproximadamente.

## Cómo funciona (para entenderlo en dos líneas)

- La app es **un solo contenedor Docker** que ya lleva dentro el servidor y la interfaz web.
- Se entra desde cualquier dispositivo de casa en `http://IP-DEL-NAS:8080`.
- Todos los datos (cuentas, tareas, propinas y copias) viven en la carpeta `data` que está junto al archivo `docker-compose.yml` del NAS. **No se pierden** al actualizar ni al reiniciar el contenedor.

---

## Parte 1 — Comprobar la imagen en GitHub

La imagen Docker se construye sola en GitHub con el flujo incluido en `.github/workflows/docker-publish.yml`. Se publica en `ghcr.io/cibervanon/appcasa:latest`.

1. Entra en tu repositorio: <https://github.com/Cibervanon/APPCASA>.
2. Pulsa la pestaña **Actions**.
3. Debe aparecer en verde la ejecución **«Publicar imagen Docker»** (la más reciente). Tarda unos 2–4 minutos. Si aparece en amarillo, espera; si aparece en rojo, ábrela y mira el paso que falló (lo más habitual: el nombre de imagen debe ir en minúsculas y el flujo ya lo convierte solo).
4. Abre la página del paquete: <https://github.com/users/Cibervanon/packages/container/package/appcasa> (también puedes llegar desde tu perfil de GitHub → **Packages** → `appcasa`). Debe ser **público** para que el NAS lo descargue sin iniciar sesión; en este repositorio ya se publica como público.
5. Si en tu caso aparece como privado, cámbialo una sola vez: botón **Package settings** → baja hasta **Danger Zone** → **Change visibility** → **Public** → escribe `appcasa` para confirmar. (El repositorio es público, así que la imagen hereda esa visibilidad; no tiene por qué hacer falta.)

> **¿Por qué es pública?** El repositorio no contiene datos personales: solo el código, las capturas con datos de ejemplo y la documentación. Los datos reales de tu familia estarán únicamente en tu NAS. Si alguna vez la haces privada, tendrás que iniciar sesión en el registro desde el NAS por SSH con un token de GitHub (`read:packages`) o usar la Ruta B (compilar en el NAS).

> ¿No ves el paquete? Entra en GitHub → tu avatar → **Your packages** → `appcasa`. Si aún no existe, abre **Actions** y ejecuta el flujo a mano (**Publicar imagen Docker → Run workflow**).

---

## Parte 2 — Averiguar la IP del NAS y crear la carpeta

### 2.1. Apunta la IP del NAS

- En la pantalla física del NAS: la IP aparece en la pantalla de inicio o en **Ajustes → Red**.
- O en el navegador: abre el escritorio de UGOS Pro → **Panel de control** → **Red**.
- Será algo parecido a `192.168.1.50`. Anótala: la usaremos como `IP-DEL-NAS`.

Nunca uses una dirección que empiece por `100.` o `172.` en esta parte: esas pueden ser de Docker; la IP de tu red de casa suele empezar por `192.168.`

### 2.2. Crea la carpeta del proyecto

1. Abre la app **Archivos** de UGOS Pro.
2. Entra en la carpeta compartida **`docker`** (la creó la app Docker; normalmente está en la raíz del volumen principal, ruta `/volume1/docker`).
3. Crea dentro una carpeta nueva llamada **`appcasa`**.

### 2.3. Sube el archivo de configuración

1. Descarga el archivo [`docker-compose.ghcr.yml`](https://github.com/Cibervanon/APPCASA/blob/main/docker-compose.ghcr.yml) del repositorio (botón **Download raw file**, el icono de descargar).
2. En tu ordenador, cámbiale el nombre a **`docker-compose.yml`**.
3. En **Archivos**, entra en `docker/appcasa` y sube ese archivo.
4. Comprueba que dentro de `docker/appcasa` hay un archivo llamado exactamente `docker-compose.yml`. El archivo ya apunta a la imagen correcta (`ghcr.io/cibervanon/appcasa:latest`); no hace falta editar nada.

> Opcional: si el puerto 8080 ya está ocupado en tu NAS, crea en `docker/appcasa` un archivo de texto llamado `.env` con esta línea: `APP_PORT=8090`. El archivo `.env` no debe llamarse `.env.txt`.

---

## Parte 3 — Crear el proyecto en la app Docker

1. Abre la app **Docker** en UGOS Pro.
2. Entra en la pestaña **Proyecto**.
3. Pulsa **Crear**.
4. **Nombre del proyecto:** `appcasa`.
5. **Ruta:** selecciona la carpeta `docker/appcasa` que has preparado (o escribe la ruta, por ejemplo `/volume1/docker/appcasa`).
6. UGOS Pro detecta el archivo `docker-compose.yml` y muestra la configuración. Si te pide un texto, pega el contenido del archivo.
7. Pulsa **Desplegar** (en algunas versiones se llama **Implementar** o **Aceptar**).
8. Verás cómo descarga la imagen `ghcr.io/cibervanon/appcasa:latest` y crea el contenedor `appcasa`. Espera hasta que el estado sea **En ejecución** y **Saludable** (unos 10–40 segundos).

Si el proyecto se queda en error:

- Abre el proyecto → **Registros** y mira la última línea en rojo.
- Si dice `unauthorized` o `denied`: la imagen de `ghcr.io` sigue siendo privada. Vuelve a la Parte 1, punto 5.
- Si dice `manifest unknown`: la Action aún no ha terminado o falló. Revisa **Actions** en GitHub.
- Si dice que el puerto está ocupado: crea el `.env` con `APP_PORT=8090` (Parte 2.3) y pulsa **Re-desplegar**.
- Si dice `Error: unable to open database file`: la carpeta `data` del NAS no deja escribir a la app. La imagen 1.1.1 y posteriores lo arreglan solas; actualiza el compose y la imagen (Parte 7) y vuelve a desplegar.

---

## Parte 4 — Primer arranque y configuración de la familia

1. En el navegador de tu ordenador, escribe: `http://IP-DEL-NAS:8080` (cambia `IP-DEL-NAS` por la IP que apuntaste; si cambiaste el puerto, usa el nuevo).
2. Como es la primera vez, aparece el **asistente de configuración** en tres pasos:
   - **Paso 1 — Nombre de la familia:** por ejemplo, «Nuestra casa».
   - **Paso 2 — Primer administrador:** nombre (por ejemplo, Mamá o tu nombre), un avatar y una **contraseña de 8 caracteres o más**.
   - **Paso 3 — Segundo administrador:** la otra persona adulta, con su propia contraseña.
3. Al terminar entras directamente en la app con la sesión del primer administrador.
4. Comprueba las tareas de serie en **Tareas** (menú lateral o Ajustes → Administración):
   - 🧺 **Lavadora — 4 €**
   - 🍽️ **Lavavajillas — 3 €**
   - 🧹 **Limpieza del suelo — 4 €**
5. Ve a **Familia** (Ajustes → Administración → Familia o barra lateral) y pulsa **+ Hijo/a** para crear una cuenta por hijo o hija: nombre, personaje (avatar), color y **PIN de 4 números**. Repite por cada hijo.
6. Entra en **Ajustes → Mi perfil** si quieres cambiar tu personaje y tu color.
7. Prueba a entrar en **Hoy**, elegir a un hijo y marcar una tarea. Luego pulsa **Deshacer** en el aviso que aparece abajo.

¡Ya funciona! A partir de aquí, todo lo demás es opcional pero recomendado.

### Primeros ajustes útiles (administradores)

- **Ajustes → Recordatorios:** hora del recordatorio diario (por defecto 20:00) y si quieres enviarlo.
- **Ajustes → Modo vacaciones:** fechas en las que no hay tareas ni recordatorios y las rachas no se rompen.
- **Ajustes → Copias de seguridad:** se hace una copia sola cada noche a las 03:00; aquí también puedes hacer una al momento.
- **Ajustes → Exportar:** descarga un mes en CSV (Excel) o PDF.

---

## Parte 5 — HTTPS con Tailscale (recomendado)

### Para qué sirve

Los navegadores solo permiten **instalar la app de verdad** en la pantalla de inicio, **usarla sin conexión**, recibir **notificaciones** y usar el botón **«Buscar actualizaciones»** cuando la dirección empieza por **https://**. Con `http://IP-DEL-NAS:8080` la app funciona y se puede usar a diario (y en Android se puede crear un acceso directo), pero le faltan esas funciones.

[Tailscale](https://tailscale.com) es una red privada gratuita entre tus dispositivos. Solo entra quien tenga tu cuenta y te da una dirección segura `https://…ts.net` para toda la casa, sin abrir puertos en el router y sin pagar dominios ni certificados.

### Pasos (ruta con contenedor, funciona en cualquier UGOS)

1. Crea una cuenta gratuita en <https://tailscale.com> e instala la app de Tailscale en los móviles y ordenadores que vayan a usar AppCasa (inicia sesión con la misma cuenta en todos).
2. En la consola web de Tailscale (<https://login.tailscale.com/admin>):
   - Entra en **Settings → Keys → Generate auth key** y copia la clave que empieza por `tskey-auth-...` (guárdala, no la publiques).
   - Entra en **DNS** y activa **MagicDNS** y **HTTPS** (si te pregunta, acepta).
   - Apunta tu dominio de Tailscale, por ejemplo `tu-red.ts.net` (arriba en la consola o en la pestaña DNS).
3. En `docker/appcasa` del NAS, sustituye el `docker-compose.yml` por el archivo [`docker-compose.tailscale.yml`](https://github.com/Cibervanon/APPCASA/blob/main/docker-compose.tailscale.yml) del repositorio. Ya incluye la app, Tailscale y la actualización automática juntos.
4. Crea la carpeta `docker/appcasa/tailscale/config` y dentro un archivo `serve.json` con este contenido:

   ```json
   {
     "TCP": { "443": { "HTTPS": true } },
     "Web": {
       "${TS_CERT_DOMAIN}:443": {
         "Handlers": { "/": { "Proxy": "http://127.0.0.1:8080" } }
       }
     }
   }
   ```

5. Crea (o edita) el archivo `docker/appcasa/.env` con dos líneas:

   ```env
   TS_AUTHKEY=tskey-auth-tu-clave-completa
   TS_CERT_DOMAIN=appcasa.tu-red.ts.net
   ```

   Cambia `tu-red.ts.net` por tu dominio real de Tailscale. El nombre del equipo será `appcasa` (el `hostname` del contenedor) y la dirección final será `https://appcasa.tu-red.ts.net`.

6. En la app **Docker** del NAS, abre el proyecto `appcasa`, pulsa **Re-desplegar** (o **Actualizar**) y espera a que los contenedores `appcasa`, `appcasa-tailscale` y `appcasa-watchtower` estén en ejecución. En **Registros** de `appcasa-tailscale` debe verse que se ha conectado.
7. En un dispositivo con Tailscale instalado y conectado, abre **https://appcasa.tu-red.ts.net**. Debe aparecer la pantalla de entrar de AppCasa con el candado de conexión segura.

> **Si tu UGOS ya trae Tailscale en el Centro de Aplicaciones**, puedes usar esa app en lugar del contenedor: instálala, inicia sesión, activa HTTPS y ejecuta una vez por SSH `tailscale serve --bg 8080`. La dirección que te muestre será la de AppCasa.
>
> El archivo `docker-compose.tailscale.yml` es una plantilla: Tailscale cambia a veces detalles de su contenedor. Si no arranca, mira sus registros y, mientras tanto, la app sigue funcionando en `http://IP-DEL-NAS:8080`.

### Alternativa: tu propio dominio con proxy HTTPS

Si ya tienes un dominio y un proxy inverso (Nginx Proxy Manager, Caddy o el proxy de UGOS) con certificado Let's Encrypt, apunta el proxy a `http://IP-DEL-NAS:8080`. Añade en `.env` `COOKIE_SECURE=1`. **No abras el puerto 8080 a internet**: AppCasa está pensada para la red de casa o Tailscale.

---

## Parte 6 — Instalar la app en los móviles

Hazlo con la dirección HTTPS de Tailscale abierta en el móvil (con la app Tailscale conectada):

**Android (Chrome):**
1. Abre `https://appcasa.tu-red.ts.net` en Chrome.
2. Toca el menú **⋮** (tres puntos arriba a la derecha).
3. Elige **Instalar aplicación** (o **Añadir a pantalla de inicio → Instalar**).
4. Confirma. Aparecerá el icono de AppCasa como una app más.

**iPhone / iPad (Safari):**
1. Abre `https://appcasa.tu-red.ts.net` en Safari.
2. Toca **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elige **Añadir a pantalla de inicio**.
4. Comprueba que está activado **Abrir como app web** y toca **Añadir**.

También puedes entrar desde el ordenador en `https://appcasa.tu-red.ts.net`: en **Ajustes → Instalar en el móvil** hay un botón que intenta instalar la app o te muestra los pasos según tu móvil.

**Primer uso en cada móvil:** abre la app, elige tu nombre y entra con tu PIN o contraseña. Si eres hijo/a, en **Ajustes** puedes activar **«Avisarme si no marco tareas»** y probar la notificación.

### Widget para Android y Nothing OS (opcional)

Si quieres un widget en la pantalla de inicio, descarga el APK desde **[GitHub Releases](https://github.com/Cibervanon/APPCASA/releases/latest)**, instálalo en el móvil y conéctalo a la misma dirección del NAS. Funciona junto con la PWA y no cambia nada del NAS. Guía: [ANDROID-WIDGET.md](ANDROID-WIDGET.md).

---

## Parte 7 — Actualizar AppCasa

**Actualizar solo la app en el móvil (sin tocar el NAS):** en **Ajustes → Buscar actualizaciones**. Si hay una versión nueva publicada en el NAS, aparecerá **«Actualizar ahora»** en el aviso de abajo; púlsalo y la app se recarga con los archivos nuevos sin reinstalar nada. Si no hay cambios, dice «Estás al día».

**Publicar una versión nueva en el NAS (automático):**

Los archivos `docker-compose.ghcr.yml` y `docker-compose.tailscale.yml` incluyen **Watchtower**, que cada noche a las 04:00 mira si hay una imagen nueva de AppCasa y recrea el contenedor `appcasa` con ella. Solo toca AppCasa: ni Tailscale ni tus datos se modifican.

1. Sube los cambios al repositorio de GitHub (rama `main`).
2. Espera a que la Action **«Publicar imagen Docker»** termine en verde (2–4 minutos).
3. No tienes que hacer nada en el NAS: esa noche Watchtower descarga la imagen nueva y reinicia la app sola.
4. Al día siguiente abre la app en el móvil y pulsa **Actualizar ahora** cuando aparezca el aviso (o Ajustes → Buscar actualizaciones → Buscar).

**Actualizar al momento (sin esperar a la noche):** en el NAS, **Docker → Proyecto → `appcasa` → Re-desplegar**. El archivo incluye `pull_policy: always`, así que vuelve a descargar la última imagen. Si tu versión de UGOS reutiliza la imagen antigua, entra por SSH y fuerza la descarga:

```bash
cd /volume1/docker/appcasa
sudo docker compose pull appcasa
sudo docker compose up -d
```

Tus datos no se tocan: viven en `data`. Al arrancar, el servidor aplica solo los cambios de base de datos que hagan falta.

> Si prefieres actualizar a mano, borra el servicio `watchtower` y la etiqueta `com.centurylinklabs.watchtower.enable` del servicio `appcasa` en `docker/appcasa/docker-compose.yml`, y pulsa Re-desplegar.
>
> Nota: este compose es nuevo (versión 1.1.1). Si tenías el anterior, sustituye `docker/appcasa/docker-compose.yml` por el nuevo `docker-compose.ghcr.yml` renombrado y redespliega.

---

## Parte 8 — Copias de seguridad y restauración

**Automáticas.** Cada noche a las 03:00 (hora de Madrid) AppCasa guarda una copia consistente de la base de datos en `docker/appcasa/data/backups/casa-AAAAMM-DD.db` y conserva las 14 últimas. En **Ajustes → Copias de seguridad** ves la última y puedes hacer una manual.

**Copia fuera del NAS (muy recomendado).** Una copia en el mismo disco no protege de un fallo del NAS. En UGOS Pro, programa con la app **Backup** (o copia a mano de vez en cuando) la carpeta `docker/appcasa/data` a un USB o a otro equipo. El archivo importante es `casa.db`.

**Restaurar una copia:**

1. En **Docker → Proyecto**, detén el proyecto `appcasa`.
2. En **Archivos**, entra en `docker/appcasa/data`. Renombra `casa.db` a `casa.db.antes` (por si acaso) y borra `casa.db-wal` y `casa.db-shm` si existen.
3. Copia la copia elegida (`backups/casa-AAAAMM-DD.db`) a `docker/appcasa/data` y llámala `casa.db`.
4. Vuelve a iniciar el proyecto y comprueba que los datos son los esperados.

**Cambiar de NAS o reinstalar:** copia la carpeta `docker/appcasa` completa (código y `data`) al equipo nuevo, crea el proyecto Docker y despliega.

---

## Parte 9 — Problemas frecuentes

| Problema | Solución |
|---|---|
| El proyecto no arranca: `unauthorized`, `denied` o `failed to resolve reference` | La imagen de `ghcr.io` es privada. Entra en GitHub → Packages → `appcasa` → Package settings → Danger Zone → Change visibility → **Public**. Después pulsa Re-desplegar. |
| El proyecto no arranca: `manifest unknown` | La Action aún no ha terminado o ha fallado. Revisa **Actions** en GitHub y ejecuta el flujo otra vez. |
| El registro dice `Error: unable to open database file` (`ERR_SQLITE_ERROR`) | La carpeta `docker/appcasa/data` no deja escribir al usuario de la app. La imagen 1.1.1 y posteriores lo arreglan solas al arrancar (ajustan los permisos y, si no se puede, arrancan como root). Actualiza el compose y la imagen (Parte 7). Si quieres arreglarlo a mano: por SSH `sudo chown -R 1000:1000 /volume1/docker/appcasa/data` y reinicia el proyecto. |
| No abre `http://IP-DEL-NAS:8080` | Comprueba que el contenedor está «En ejecución» y «Saludable». Verifica la IP del NAS (no uses una IP de Docker). En el móvil, asegúrate de estar en la misma Wi-Fi. Si cambiaste `APP_PORT`, usa el puerto nuevo. |
| El puerto 8080 está ocupado | Crea `docker/appcasa/.env` con `APP_PORT=8090`, pulsa Re-desplegar y entra por el puerto 8090. |
| «Demasiados intentos» al entrar | Espera 10 minutos. Es la protección contra adivinanzas de PIN y contraseña (8 fallos seguidos). |
| He olvidado la contraseña de administrador o el PIN de un hijo | Restablécelo desde SSH en el NAS: `sudo docker compose exec appcasa node server/scripts/reset-password.mjs Mamá nuevaClave123` (o el nombre del hijo y su nuevo PIN de 4 números). Dentro del contenedor los datos ya apuntan a `/data`. También puedes hacerlo por SSH con `cd /volume1/docker/appcasa` antes del comando. |
| El móvil no ofrece «Instalar aplicación» | Estás entrando por `http://`. Activa HTTPS (Tailscale, Parte 5) y abre la dirección `https://…ts.net`. |
| La dirección de Tailscale no carga | Comprueba que la app Tailscale del móvil está conectada; que los contenedores `appcasa` y `appcasa-tailscale` están en ejecución; y que `TS_CERT_DOMAIN` coincide con el nombre del equipo en la consola de Tailscale. Mira los registros de `appcasa-tailscale`. |
| No llegan las notificaciones | Cada móvil debe abrir la app por HTTPS, haberla instalado, entrar con el hijo que quiera recibirlas y activarlas en Ajustes → Notificaciones. El sistema operativo decide cuándo mostrarlas (ahorro de batería, No molestar…). Usa «Probar» para comprobarlo. |
| Sale «Hay una actualización disponible» y no desaparece | Pulsa «Actualizar ahora» en el aviso o en Ajustes. Si sigue igual, cierra la app por completo y vuelve a abrirla. |
| Has perdido el móvil con la sesión abierta | Cambia la contraseña o el PIN de esa persona (Ajustes → Familia, o tu propia clave en Ajustes). Se cierran todas las sesiones abiertas de esa cuenta. |

Para revisar registros: app **Docker** → **Proyecto** → `appcasa` → **Registros**. También por SSH: `cd /volume1/docker/appcasa && sudo docker compose logs -f appcasa`.

---

## Ruta B — Compilar en el propio NAS (sin usar la imagen de GitHub)

Solo si prefieres no usar la imagen publicada (por ejemplo, si hicieras privado el repositorio y no quisieras configurar tokens).

1. Descarga el repositorio desde GitHub (**Code → Download ZIP**) y descomprímelo en tu ordenador.
2. Comprime las carpetas y archivos que necesitas: `Dockerfile`, `docker-compose.yml`, `server/` y `web/`. No hace falta incluir `node_modules`, `data`, `docs`, `screenshots` ni `.git`.
3. En **Archivos** del NAS, sube ese zip a `docker/appcasa` y descomprímelo allí. Debe quedar `docker/appcasa/docker-compose.yml` junto a las carpetas `server` y `web` (y el archivo `Dockerfile`).
4. Opción con SSH (recomendada):

   ```bash
   cd /volume1/docker/appcasa
   sudo docker compose up -d --build
   ```

   La primera vez descarga Node 24 y las dependencias (necesita internet en el NAS) y tarda unos minutos. Al terminar verás `Container appcasa Started`.
5. Opción desde la app Docker: **Proyecto → Crear**, nombre `appcasa`, carpeta `docker/appcasa`; si tu versión de UGOS permite construir imágenes desde el proyecto, pulsa **Desplegar**. Si solo acepta imágenes ya hechas, usa el paso 4 por SSH.

Para actualizar en la Ruta B: copia los archivos nuevos y repite `sudo docker compose up -d --build`. Los datos siguen en `docker/appcasa/data`.

---

## Lista de comprobación final

- [ ] La Action «Publicar imagen Docker» está en verde y el paquete `appcasa` es público.
- [ ] El proyecto `appcasa` aparece **En ejecución** y **Saludable** en la app Docker (con Watchtower incluido, se ven `appcasa` y `appcasa-watchtower`).
- [ ] `http://IP-DEL-NAS:8080` abre la pantalla de entrar y ya existen los dos administradores y las tres tareas (4 €, 3 €, 4 €).
- [ ] Cada hijo tiene su cuenta con PIN y has probado a marcar una tarea.
- [ ] (Recomendado) Tailscale funciona y `https://…ts.net` abre la app con HTTPS.
- [ ] La app está instalada en los móviles y «Buscar actualizaciones» dice «Estás al día».
- [ ] Sabes dónde está `docker/appcasa/data` y tienes idea de cómo copiarlo a un USB.

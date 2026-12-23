# Instalación en el NAS (UGREEN NASync DXP4800 Plus)

Esta guía deja AppCasa funcionando en tu NAS con Docker, accesible desde los móviles y ordenadores de casa. No hace falta saber programar: solo copiar, pegar y pulsar botones.

> **Probado en:** la app se ha probado a fondo en un ordenador con Chrome. El NAS DXP4800 Plus tiene Docker (amd64) y el proyecto está preparado para él, pero la construcción de la imagen dentro de Docker **no se ha podido probar en el equipo donde se desarrolló**. Si algo falla, al final tienes una sección de problemas frecuentes y los registros del proyecto en la app Docker.

## 1. Qué necesitas

- Un NAS **UGREEN NASync DXP4800 Plus** con **UGOS Pro** y la app **Docker** instalada desde el Centro de Aplicaciones.
- El NAS y los móviles/ordenadores en la misma red de casa (Wi-Fi o cable).
- Una cuenta de **GitHub** (gratuita) si eliges la ruta recomendada A.
- 10 minutos. La primera vez que se construye la imagen en el NAS puede tardar unos minutos más.

## 2. Cómo funciona

- La app es **un solo contenedor** Docker: dentro lleva el servidor y la interfaz web ya compilada.
- Escucha en el puerto **8080** del NAS. Se entra desde cualquier dispositivo de casa en `http://IP-DEL-NAS:8080`.
- Todos los datos (usuarios, tareas, propinas, copias) están en la carpeta **`data/`** del proyecto, montada en `/data` dentro del contenedor:
  - `casa.db` → base de datos SQLite.
  - `backups/casa-AAAAMM-DD.db` → copia automática diaria (se guardan 14).
- Si borras el proyecto y lo vuelves a crear con la misma carpeta `data/`, no pierdes nada.

## 3. Ruta A — Imagen automática con GitHub (recomendada, sin SSH)

La idea: subes el código a GitHub, GitHub construye la imagen Docker por ti y tu NAS solo la descarga.

### 3.1. Sube el repositorio a GitHub

1. Entra en [github.com](https://github.com) y crea un repositorio nuevo, por ejemplo `appcasa`. Puede ser **público** (no contiene ningún dato personal: las capturas usan datos de ejemplo) o privado.
2. Sube el contenido de esta carpeta. Con GitHub Desktop: **File → Add local repository**, elige la carpeta del proyecto, **Publish repository**. (En este equipo el repositorio ya está preparado con su historial de commits; solo falta pulsar *Publish*).
3. Espera 2–5 minutos. Ve a la pestaña **Actions** del repositorio y comprueba que **«Publicar imagen Docker»** termina en verde.

> **Repositorio público:** la imagen en `ghcr.io` se puede descargar sin iniciar sesión, ideal para el NAS.
> **Repositorio privado:** la imagen también será privada. Para que el NAS pueda descargarla, tendrás que iniciar sesión una vez en `ghcr.io` con un token de GitHub (Ajustes de GitHub → Developer settings → Personal access tokens → permisos `read:packages`) mediante SSH: `docker login ghcr.io`. Si no quieres complicarte, usa la **Ruta B** o haz público el repositorio.

### 3.2. Prepara la carpeta en el NAS

1. Abre la app **Archivos** de UGOS Pro.
2. Entra en la carpeta compartida **`docker`** (la crea la app Docker; normalmente está en `docker` del volumen principal, ruta `/volume1/docker`).
3. Crea una carpeta llamada **`appcasa`**.
4. Descarga del repositorio el archivo [`docker-compose.ghcr.yml`](../docker-compose.ghcr.yml), cámbiale el nombre a **`docker-compose.yml`** y súbelo a `docker/appcasa`.
5. Ábrelo con el editor de texto de Archivos (o en tu ordenador antes de subirlo) y sustituye `USUARIO` por tu usuario de GitHub **en minúsculas**. La línea debe quedar como `image: ghcr.io/tuusuario/appcasa:latest`.
6. Opcional: crea también un archivo `.env` en `docker/appcasa` si quieres cambiar el puerto o la zona horaria (mira [`.env.example`](../.env.example)).

### 3.3. Crea el proyecto en Docker

1. Abre la app **Docker** → pestaña **Proyecto** → **Crear**.
2. Nombre del proyecto: `appcasa`.
3. Ruta: selecciona la carpeta `docker/appcasa` que acabas de crear.
4. UGOS detecta el archivo `docker-compose.yml`. Si te muestra un cuadro de texto para pegar la configuración, pega el contenido de ese archivo.
5. Pulsa **Desplegar** (o **Implementar**). Verás cómo descarga la imagen y arranca el contenedor.
6. Espera a que el contenedor aparezca como **En ejecución** y **Saludable** (unos 10–30 segundos).

### 3.4. Primer arranque

1. Averigua la IP de tu NAS: app **Panel de control** → **Red** (también la ves en la pantalla del NAS). Será algo como `192.168.1.50`.
2. Abre en el navegador de tu ordenador: `http://IP-DEL-NAS:8080`.
3. La app te llevará al **asistente de configuración**:
   - Nombre de la familia (p. ej. «Nuestra casa»).
   - Administrador 1 (papá) y Administrador 2 (mamá), cada uno con su **contraseña de 8 caracteres o más**.
   - Las tareas de serie ya vienen creadas con sus tarifas: **Lavadora 4 €**, **Lavavajillas 3 €**, **Limpieza del suelo 4 €**.
4. Entra con uno de los administradores y ve a **Familia** para añadir a tus hijos (nombre y **PIN de 4 números**).
5. ¡Listo! Ya se puede usar desde cualquier dispositivo de casa.

## 4. Ruta B — Compilar en el propio NAS (sin GitHub)

Útil si no quieres usar GitHub o si tu repositorio es privado y no vas a iniciar sesión en el registro de contenedores.

### 4.1. Copia el proyecto al NAS

1. En tu ordenador, descarga o copia la carpeta del proyecto **sin** `node_modules`, `data`, `data-demo`, `.tmp` ni `web/dist` (no hacen falta).
2. Comprime lo que queda en un `.zip`.
3. En UGOS Pro, app **Archivos** → carpeta `docker` → crea la carpeta `appcasa` → sube el zip y descomprímelo ahí. Debe quedar `docker/appcasa/docker-compose.yml`, `docker/appcasa/server`, `docker/appcasa/web`, etc.

### 4.2. Construye y arranca

Opción 1 — **Docker → Proyecto → Crear**:

- Nombre: `appcasa`; ruta: la carpeta `docker/appcasa`; configuración: el archivo `docker-compose.yml` (incluye `build:`).
- Pulsa **Desplegar**. Si tu versión de UGOS permite construir imágenes desde el proyecto, verás el proceso de compilación en el registro (varios minutos la primera vez). Cuando acabe, continúa en el paso 3.4.

Opción 2 — **por SSH** (funciona siempre):

1. Activa SSH en el panel de control de UGOS si no lo tienes activo y conéctate desde un ordenador: `ssh tu_usuario@IP-DEL-NAS`.
2. Ejecuta:

   ```bash
   cd /volume1/docker/appcasa     # ajusta la ruta si tu volumen principal no es volume1
   sudo docker compose up -d --build
   ```

   La primera vez descarga Node 24 y las dependencias (necesita internet en el NAS) y construye la imagen. Al terminar verás `Container appcasa Started`. Continúa en el paso 3.4.

> `docker-compose.yml` usa la carpeta `./data` que hay junto al archivo. No la borres nunca: ahí están tus datos.

## 5. HTTPS: instalar la app en el móvil con todas las funciones

### Por qué hace falta

Los navegadores solo permiten **instalar una PWA de verdad**, guardar la app **sin conexión**, **notificaciones push** y el botón **«Buscar actualizaciones»** cuando la web se abre con **HTTPS** (o en `localhost`). Por `http://IP-DEL-NAS:8080` la app funciona y se puede usar a diario, pero el móvil la tratará como una web normal: sin instalación completa, sin modo sin conexión y sin notificaciones.

### Opción recomendada: Tailscale (gratis, sin abrir puertos)

[Tailscale](https://tailscale.com) crea una red privada entre tus dispositivos (como una VPN sencilla). Solo entra quien tenga tu cuenta. Te da una dirección `https://…ts.net` válida para toda la familia aunque estéis fuera de casa.

**Camino rápido si UGOS te deja instalar Tailscale:**

1. Instala Tailscale en el NAS (app de UGOS o paquete oficial; si no aparece, usa el camino con contenedor de abajo).
2. Inicia sesión con tu cuenta y activa **MagicDNS** y **HTTPS** en la consola de Tailscale (`DNS → Enable HTTPS`).
3. Por SSH, publica AppCasa dentro de tu red Tailscale:

   ```bash
   tailscale serve --bg 8080
   ```

   Tailscale te mostrará la dirección `https://nombre-del-nas.tu-red.ts.net`. Esa es la dirección de AppCasa.

**Camino con contenedor (si no tienes Tailscale instalado en UGOS):**

1. En la consola de Tailscale crea una **auth key**: *Settings → Keys → Generate auth key*.
2. Mira tu dominio Tailscale en la pestaña **DNS** (algo como `appcasa.tail1234.ts.net`).
3. En `docker/appcasa`, usa el archivo [`docker-compose.tailscale.yml`](../docker-compose.tailscale.yml) como `docker-compose.yml` y crea `tailscale/config/serve.json` con el contenido que indica el comentario del archivo.
4. Crea un `.env` en `docker/appcasa` con:

   ```env
   TS_AUTHKEY=tskey-auth-xxxxxxxxxxxxxxxx
   TS_CERT_DOMAIN=appcasa.tail1234.ts.net
   ```

   (Cambia el dominio por el tuyo real; debe coincidir con el nombre del equipo en Tailscale).
5. En Docker, edita el proyecto y pulsa **Re-desplegar** / **Implementar**. El contenedor `appcasa-tailscale` debe quedar en ejecución.
6. Instala **Tailscale** en cada móvil u ordenador que vaya a usar la app, inicia sesión con la misma cuenta y abre `https://appcasa.tail1234.ts.net`.

> El archivo `docker-compose.tailscale.yml` es una plantilla de ejemplo: tailscale cambia detalles de su contenedor de vez en cuando. Si no arranca, mira sus registros en Docker. Mientras tanto, la app sigue funcionando en `http://IP-DEL-NAS:8080`.

### Alternativa: dominio propio con proxy HTTPS

Si ya tienes un dominio y un proxy inverso (Nginx Proxy Manager, Caddy o el proxy de UGOS) con certificado Let's Encrypt, apunta el proxy a `http://IP-DEL-NAS:8080`. Añade en el `.env` `COOKIE_SECURE=1` si sirves la app solo por HTTPS. **No abras el puerto 8080 a internet**: AppCasa está pensada para la red de casa o para Tailscale.

## 6. Instalar la app en el móvil

Con la dirección HTTPS de Tailscale abierta en el móvil (y Tailscale activo):

**Android (Chrome):**
1. Menú **⋮** → **Instalar aplicación** (o **Añadir a pantalla de inicio → Instalar**).
2. Confirma. Aparecerá el icono de AppCasa como una app más.

**iPhone / iPad (Safari):**
1. Botón **Compartir** (el cuadrado con la flecha) → **Añadir a pantalla de inicio**.
2. Confirma con **Añadir**. Se abrirá a pantalla completa.

Si abres la app por `http://IP-DEL-NAS:8080` (sin HTTPS), en Chrome Android puedes crear un acceso directo (*Añadir a pantalla de inicio*), pero no será una PWA instalada: no habrá modo sin conexión ni notificaciones.

## 7. Primeros pasos recomendados

1. Entra como administrador y revisa **Tareas**: tarifas (Lavadora 4 €, Lavavajillas 3 €, Suelo 4 €) y crea las que os falten.
2. En **Familia**, añade a cada hijo con su PIN de 4 números. Los hijos ven lo que gana cada hermano y marcan solo sus tareas.
3. En **Ajustes**, activa las notificaciones en los móviles que las quieran recibir.
4. Prueba a cerrar el mes cuando acabe (por ejemplo, el último día del mes): quedará el resumen guardado con las tarifas de ese mes.
5. La primera vez que pagues a un hijo, regístralo en **Dinero → Registrar pago**.

## 8. Actualizar AppCasa

**Actualizar solo la app en el móvil (sin tocar el NAS):** en **Ajustes → Buscar actualizaciones**. Si hay una versión nueva publicada en el NAS, aparecerá «Actualizar ahora»; pulsa y se recargan los archivos nuevos sin reinstalar nada.

**Publicar una versión nueva en el NAS:**

- **Ruta A:** sube los cambios a GitHub (`main`). Espera a que la Action termine en verde. En el NAS, Docker → Proyecto `appcasa` → **Re-desplegar** / **Actualizar** (o detén y vuelve a iniciar el proyecto). Descargará la imagen `latest` nueva. El contenedor arranca y la app detecta la versión nueva.
- **Ruta B:** copia los archivos nuevos a `docker/appcasa` y ejecuta `sudo docker compose up -d --build`.

Tus datos no se tocan: viven en `data/`. Al arrancar, el servidor aplica las migraciones de base de datos que hagan falta.

> Opcional: puedes añadir [Watchtower](https://containrrr.dev/watchtower/) a tu NAS para que actualice automáticamente los contenedores. No viene incluido para que tú decidas cuándo se actualiza.

## 9. Copias de seguridad y restauración

**Automáticas.** Cada noche a las 03:00 (hora de Madrid) AppCasa guarda una copia consistente de la base de datos en `data/backups/casa-AAAAMM-DD.db` y conserva las 14 últimas. También puedes verlas desde **Ajustes → Copias de seguridad** si la interfaz las muestra.

**Copia fuera del NAS (recomendado).** Una copia dentro del mismo disco no protege de un fallo del NAS. Configura en UGOS Pro una tarea de copia de seguridad (app **Backup** / **Rsync**) de la carpeta `docker/appcasa/data` a un USB o a otro equipo. El archivo importante es `casa.db`.

**Restaurar una copia:**

1. En Docker, **detén** el proyecto `appcasa`.
2. En Archivos, entra en `docker/appcasa/data`. Renombra `casa.db` a `casa.db.antes` (por si acaso) y borra `casa.db-wal` y `casa.db-shm` si existen.
3. Copia la copia elegida (`backups/casa-AAAAMM-DD.db`) a `docker/appcasa/data` y llámala `casa.db`.
4. Vuelve a **iniciar** el proyecto. Entra y comprueba que los datos son los esperados.

**Cambiar de NAS o reinstalar:** copia la carpeta `docker/appcasa` completa (código y `data/`) al nuevo equipo y despliega con la misma configuración.

## 10. Problemas frecuentes

| Problema | Solución |
|---|---|
| El proyecto no arranca en la Ruta A: «failed to resolve reference / unauthorized» | La imagen es privada. Haz público el repositorio o inicia sesión en el NAS con `docker login ghcr.io` y un token con `read:packages`; o usa la Ruta B. |
| El proyecto no arranca en la Ruta A: «manifest unknown» | La Action aún no ha terminado o el nombre no coincide. Revisa Actions y que `image:` tenga tu usuario en **minúsculas** y el nombre del repo correcto (`appcasa`). |
| El proyecto se queda en «desplegando» o falla al construir (Ruta B) | Mira los registros del proyecto. Suele ser falta de internet en el NAS, la carpeta no contiene `web/` y `server/`, o el NAS no puede descargar `node:24-alpine`. Prueba por SSH: `sudo docker compose up -d --build`. |
| No abre `http://IP-DEL-NAS:8080` | Comprueba que el contenedor está «En ejecución» y «Saludable». Usa la IP correcta del NAS. En el móvil, asegúrate de estar en la misma Wi-Fi (no en datos móviles). |
| El puerto 8080 está ocupado | Crea un `.env` en `docker/appcasa` con `APP_PORT=8090` y redespliega. Entra entonces por el puerto 8090. |
| «Demasiados intentos» al iniciar sesión | Espera 10 minutos. Es una protección contra adivinanzas de PIN/contraseña. |
| He olvidado la contraseña de administrador o el PIN de un hijo | Restablécelo desde SSH: `sudo docker compose exec appcasa node server/scripts/reset-password.mjs Mamá nuevaClave123` (para un hijo, el nuevo PIN de 4 números). Dentro del contenedor la carpeta de datos ya es la correcta. |
| El móvil no ofrece «Instalar aplicación» | Estás entrando por `http://`. Activa HTTPS (Tailscale, sección 5) y vuelve a abrir la dirección `https://…ts.net`. |
| No llegan las notificaciones | Cada móvil debe instalar la app por HTTPS, iniciar sesión con el hijo que quiera recibirlas y activarlas en Ajustes. El navegador decide cuándo mostrarlas (ahorro de batería, no molestar…). |
| Sale «Hay una actualización disponible» y no desaparece | Pulsa «Actualizar ahora» en el aviso de abajo o en Ajustes. Si sigue igual, cierra la app y vuelve a abrirla. |

Para revisar registros: app **Docker** → **Proyecto** → `appcasa` → **Registros**. También puede verse `docker compose logs -f appcasa` por SSH.

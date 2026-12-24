# 🏠 AppCasa

**Las tareas y propinas de casa, ordenadas y privadas.** Una app que se instala en el móvil como cualquier otra y se aloja en tu NAS de UGREEN. Sin cuotas, sin anuncios y sin nube ajena.

![Licencia MIT](https://img.shields.io/badge/licencia-MIT-34C759) ![Node 24](https://img.shields.io/badge/Node.js-24-0A84FF) ![PWA](https://img.shields.io/badge/PWA-instalable-BF5AF2) ![Docker](https://img.shields.io/badge/Docker-listo-0A84FF) ![Android](https://img.shields.io/badge/Android-widget-3DDC84)

📄 **[Todas las funcionalidades, con capturas (página HTML)](funcionalidades.html)** · 🗺️ **[Mapa de evolución: ideas futuras](docs/ROADMAP.md)**

<p align="center">
  <img src="screenshots/03-hoy.png" width="230" alt="Pantalla Hoy: tareas del día y propina" />
  <img src="screenshots/06-mes-comparar.png" width="230" alt="Comparativa del mes entre los hijos" />
  <img src="screenshots/13-hoy-oscuro.png" width="230" alt="Modo oscuro" />
</p>

## ¿Qué hace?

Sustituye la hoja de Excel de tareas y propinas por una app de verdad:

- Cada hijo marca sus tareas con un toque (una vez por cada vez que la hace: ×1, ×2…).
- Los padres ven todo, pueden corregir cualquier día, cambiar tarifas, añadir o quitar tareas.
- La app calcula sola la propina del mes, el total de cada hijo, lo pagado y lo pendiente.
- Se instala en el móvil (Android e iPhone) y **todos usan siempre la misma versión**: la sirve el NAS.
- Los datos no salen de casa: viven en una base de datos dentro de tu NAS.

Tareas de serie (se pueden cambiar): 🧺 **Lavadora 4 €** · 🍽️ **Lavavajillas 3 €** · 🧹 **Limpieza del suelo 4 €**.

## Funciones

| Para los hijos | Para los padres | App y NAS |
|---|---|---|
| Pantalla «Hoy» con botones grandes | Editar cualquier día, cantidad y nota | Instalable en el móvil (PWA) |
| Ver lo que gana cada hermano | Tarifas editables, con aviso al aplicar al mes abierto | Botón «Buscar actualizaciones» y aviso de versión nueva |
| **Mi perfil:** personaje, color y cambio de PIN | Cambiar el PIN de un hijo desde Familia | Personajes, temas claro y oscuro |
| Metas de ahorro con barra de progreso | Pagos, bonificaciones y descuentos | Funciona por HTTPS y en red local |
| Rachas y 12 logros | Cierre de mes con foto fija del resumen | Copia de seguridad automática cada noche |
| Recordatorio si no marcan tareas | Exportar a CSV (Excel) y PDF para imprimir | Registro de actividad de todo lo que cambia |
| Deshacer al instante | Comparar hijos y ver el historial anual | Modo sin conexión: se marca sin red y se envía al volver |
| Teclado PIN de 4 números | **Los padres también ganan:** «También gana propinas» en Familia, con su saldo, metas y logros | Contraseñas y PIN cifrados (scrypt) |
| — | Modo vacaciones y cuentas activas/pausadas | — |
| — | — | **Widget para Android y Nothing OS** (APK aparte, pequeño y grande) |

## Capturas

Todas las capturas están hechas con la app real (`scripts/screenshots.mjs`) sobre los datos de demostración. Las de móvil tienen todas el mismo tamaño (390 × 844) y las de escritorio 1280 × 860, así la galería queda uniforme.

| Inicio de sesión | PIN | Hoy | Resumen del mes |
|---|---|---|---|
| ![Inicio de sesión](screenshots/01-inicio-sesion.png) | ![PIN](screenshots/02-pin.png) | ![Hoy](screenshots/03-hoy.png) | ![Resumen del mes](screenshots/04-mes-resumen.png) |
| ![Día a día](screenshots/05-mes-dia-a-dia.png) | ![Comparar hijos](screenshots/06-mes-comparar.png) | ![Editar día](screenshots/07-editar-dia.png) | ![Dinero](screenshots/08-dinero.png) |

| Metas y logros | Tareas y tarifas | Familia | Ajustes |
|---|---|---|---|
| ![Metas y logros](screenshots/09-metas.png) | ![Tareas y tarifas](screenshots/10-tareas.png) | ![Familia](screenshots/11-familia.png) | ![Ajustes](screenshots/12-ajustes.png) |
| ![Hoy en modo oscuro](screenshots/13-hoy-oscuro.png) | ![Mes en modo oscuro](screenshots/14-mes-oscuro.png) | ![Mi perfil](screenshots/17-mi-perfil.png) | ![Cambiar mi PIN](screenshots/18-cambiar-pin.png) |

**En el ordenador** (barra lateral y pantalla ancha):

| Hoy en escritorio | Mes en escritorio |
|---|---|
| ![Hoy en escritorio](screenshots/15-escritorio-hoy.png) | ![Mes en escritorio](screenshots/16-escritorio-mes.png) |

## Widget para Android y Nothing OS (APK)

Un widget de verdad para la pantalla de inicio, con tamaño **pequeño** y **grande**. Muestra el resumen de toda la familia si entras como padre o madre, o tus tareas y lo que llevas ganado si entras como hijo o hija. Funciona **junto con la PWA**: los datos son los mismos y viven en tu NAS.

**Descargar:** [última versión en GitHub Releases](https://github.com/Cibervanon/APPCASA/releases/latest) (`appcasa-widget-1.0.1.apk`). Todas las versiones se firman con la misma clave fija, así que las nuevas se instalan encima de las anteriores sin desinstalar y conservan la sesión.

1. Descarga el APK en el móvil Android y ábrelo (permite instalar apps de esta fuente).
2. Abre **AppCasa Widget**, escribe la dirección de tu NAS (`http://IP-DEL-NAS:8080` o tu `https://…ts.net` de Tailscale), pulsa **Ver cuentas** y entra con tu contraseña o PIN.
3. Mantén pulsado en la pantalla de inicio → **Widgets** → **AppCasa**. Arrástralo y estíralo para hacerlo grande o pequeño.

Guía completa, permisos y cómo publicar versiones nuevas: **[docs/ANDROID-WIDGET.md](docs/ANDROID-WIDGET.md)**.

## Instalación en el NAS (UGREEN DXP4800 Plus)

Guía paso a paso, con HTTPS, instalación en el móvil, copias y solución de problemas: **[docs/INSTALACION-NAS.md](docs/INSTALACION-NAS.md)**.

Resumen:

1. Este repositorio ya está en GitHub. La acción incluida construye la imagen Docker y la publica en `ghcr.io/cibervanon/appcasa:latest`; el paquete es **público**, así que el NAS lo descarga sin iniciar sesión.
2. Descarga [`docker-compose.ghcr.yml`](docker-compose.ghcr.yml), renómbralo a `docker-compose.yml`, súbelo a la carpeta `docker/appcasa` del NAS y en **Docker → Proyecto → Crear** pulsa **Desplegar**. No hay que editar nada.
3. Abre `http://IP-DEL-NAS:8080` y crea la familia: nombre, los dos administradores (papá y mamá) y listo. La instalación empieza **vacía** (solo trae las tres tareas de serie). Después añade las cuentas de los hijos.
4. Las actualizaciones son automáticas: cada noche Watchtower comprueba si hay una imagen nueva y actualiza el contenedor sin tocar los datos.
5. Opcional pero recomendado: activa **HTTPS con Tailscale** para instalar la app en los móviles con modo sin conexión y notificaciones.
6. Opcional: instala el **widget para Android y Nothing OS** desde [Releases](https://github.com/Cibervanon/APPCASA/releases/latest) (ver más arriba).

¿Prefieres compilar en el propio NAS sin GitHub? Usa [`docker-compose.yml`](docker-compose.yml):

```bash
docker compose up -d --build
```

Los datos se guardan en la carpeta `./data` (`casa.db` y `backups/`). Nada más que configurar.

## Probar en tu ordenador

```bash
npm run setup     # instala dependencias del servidor y de la web
npm run build     # compila la interfaz web
npm run demo      # crea datos de ejemplo: Mamá/Papá (demo1234) y Francisco/María (PIN 1234)
DATA_DIR=data-demo npm start
```

Abre `http://127.0.0.1:8080`. En Windows (Git Bash): `DATA_DIR=data-demo npm start`; en PowerShell: `$env:DATA_DIR="data-demo"; npm start`.

Cuentas de demostración: **Mamá** y **Papá** con contraseña `demo1234`; **Francisco** y **María** con PIN `1234`.

Para empezar de cero (sin datos de ejemplo): borra `data-demo/` y ejecuta `npm start`; la app te llevará al asistente de configuración inicial.

## Privacidad

- **Todo se queda en tu NAS.** No hay servidores externos, ni anuncios, ni rastreadores, ni analítica.
- Las contraseñas y los PIN se guardan cifrados con `scrypt` y sal aleatoria; nunca en texto plano.
- Las sesiones usan una cookie `HttpOnly` + `SameSite=Lax`; las peticiones que modifican datos rechazan orígenes externos.
- Copia de seguridad automática diaria de la base de datos (se guardan 14) dentro del propio NAS.
- No hay registro público: solo entra quien tenga una cuenta creada por un administrador.
- Las notificaciones push (opcionales) van por los servicios del propio navegador (Google/Apple/Mozilla); el contenido lo genera tu NAS.

Detalles y recomendaciones: **[docs/PRIVACIDAD.md](docs/PRIVACIDAD.md)**.

## Documentación

| Documento | Para qué sirve |
|---|---|
| [Funcionalidades (página HTML)](funcionalidades.html) | Todas las funciones actuales con capturas, tabla de permisos, widget y privacidad; se abre en cualquier navegador |
| [Mapa de evolución](docs/ROADMAP.md) | Ideas futuras y planificación (logros nuevos, fases, a quién favorece cada una, qué no hacer); **nada está implementado** |
| [Instalación en el NAS](docs/INSTALACION-NAS.md) | Docker en UGOS Pro, HTTPS con Tailscale, instalar en el móvil, actualizar, copias y problemas frecuentes |
| [Widget para Android y Nothing OS](docs/ANDROID-WIDGET.md) | Descargar e instalar el APK, conectar con el NAS, tamaños y roles, compilar y publicar versiones |
| [Guía de uso](docs/GUIA-DE-USO.md) | Cómo usar la app día a día: hijos, padres, cierre de mes, pagos, metas… |
| [Privacidad y seguridad](docs/PRIVACIDAD.md) | Qué datos se guardan, dónde, cómo se protegen y qué hacer si pierdes el móvil o el NAS |
| [Desarrollo](docs/DESARROLLO.md) | Tecnologías, estructura, API, base de datos, pruebas y cómo regenerar capturas |
| [Seguridad](SECURITY.md) | Cómo comunicar un problema de seguridad |
| [Cambios](CHANGELOG.md) | Historial de versiones |

## Estructura del repositorio

```text
appcasa/
├─ server/                 Servidor Node.js + Express + SQLite (sin dependencias nativas)
│  ├─ src/                 Código del servidor (rutas, base de datos, lógica, copias, push)
│  ├─ scripts/             Datos de demostración y recuperación de contraseñas
│  └─ test/                Pruebas de integración (node --test)
├─ web/                    Interfaz React + TypeScript + Vite (PWA)
│  ├─ public/              Manifest, iconos
│  ├─ sw.template.js       Service Worker (caché sin conexión, push, actualización)
│  └─ src/                 Páginas, componentes, estilos y lógica de la PWA
├─ android/                App Android del widget (Java, Gradle; APK en GitHub Releases)
├─ docs/                   Manuales y mapa de evolución (ROADMAP.md)
├─ screenshots/            Capturas reales de la app
├─ funcionalidades.html    Página HTML autocontenida con todas las funcionalidades
├─ scripts/                Generador de iconos y de capturas
├─ Dockerfile              Imagen única (web + servidor) para el NAS
├─ docker-entrypoint.sh    Ajusta los permisos de la carpeta de datos al arrancar
├─ docker-compose.yml      Proyecto Docker que compila en el NAS
├─ docker-compose.ghcr.yml Proyecto Docker con la imagen publicada en GitHub
├─ docker-compose.tailscale.yml  Variante opcional con HTTPS de Tailscale
└─ .github/workflows/      Imagen Docker (GHCR) y APK del widget (Releases)
```

## Pruebas y calidad

```bash
npm test                                  # pruebas de integración del servidor (base de datos temporal)
npm --prefix web run build                # comprobación de tipos + compilación
BASE_URL=http://127.0.0.1:8090 npm run screenshots   # capturas y comprobación visual sin errores
```

Comprobado antes de publicar la versión 1.1.1:

- **5 pruebas de integración del servidor:** configuración inicial y permisos; tarifas con cierre y reapertura de mes; pagos, ajustes, metas, logros, CSV, historial anual, vacaciones, copia manual y auditoría; y dos pruebas de **familia numerosa** (5–6 hijos y 3 administradores): permisos, cambio de PIN y de perfil, cuentas pausadas y eliminadas, límite de intentos, 12 marcas simultáneas, tope de 20 por día, totales y saldos de 6 hijos.
- **Interfaz en Chrome real (25 comprobaciones):** hijos que cambian personaje y color, «Sorpréndeme», cambio de PIN con errores y acierto, entrada con el PIN nuevo, administradora que cambia su personaje y el PIN de una hija (y cierra su sesión), padre que marca por un hijo, páginas de administración bloqueadas a los hijos, login por PIN, marcar y deshacer, persistencia, service worker, «Buscar actualizaciones» → «Actualizar ahora», modo sin conexión, edición de día y capturas sin errores de navegador.
- Sin errores de página en la app.
- **Widget Android 1.0.1:** compila con Gradle (`./gradlew :app:assembleRelease`) y el APK contiene la actividad de configuración, el proveedor del widget y el permiso de internet. Se firma con la clave fija del repositorio (`android/keystore/appcasa-widget.p12`). El flujo de GitHub lo publica en Releases con la etiqueta `widget-v1.0.1`. **No se ha podido probar en un móvil Android ni en Nothing OS** en el equipo de desarrollo; el aspecto y la instalación hay que confirmarlos en el móvil.

> La imagen Docker se construye en GitHub Actions en cada cambio (amd64) y está preparada para el DXP4800 Plus. **No se ha podido arrancar dentro de un Docker real en el equipo de desarrollo**: si al desplegar en el NAS algo falla, los registros del proyecto en la app Docker muestran la causa.

## Ideas para el futuro

Todo lo que se ha pensado para más adelante está en el **[mapa de evolución](docs/ROADMAP.md)**: fases, más de 30 logros propuestos, retos semanales, tareas por días, metas con aportes, cuenta de abuelos, varias familias en el mismo NAS, Home Assistant y qué cosas no conviene añadir. **Nada de eso está implementado**: es un documento de planificación.

## Licencia

[MIT](LICENSE). Hecha con cariño para casa.

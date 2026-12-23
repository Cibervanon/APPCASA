# Widget de AppCasa para Android y Nothing OS

La app principal de AppCasa es una PWA: se instala desde el navegador y funciona en Android e iPhone. Los navegadores **no permiten** que una PWA cree widgets en la pantalla de inicio. Para tener un widget de verdad hay una app Android aparte, muy pequeña, que solo muestra el resumen de tu NAS.

- **No sustituye a la PWA:** es un complemento. Puedes seguir usando AppCasa instalada desde Chrome como siempre.
- **Mismos datos y mismas cuentas:** el widget lee `/api/home` del mismo NAS con tu sesión. Lo que marques en la PWA aparece en el widget y al revés.
- **Sin nube:** la app solo habla con la dirección de tu NAS (red local o Tailscale).

## Descargar e instalar

1. Entra en **[Releases del repositorio](https://github.com/Cibervanon/APPCASA/releases/latest)**.
2. Descarga el archivo `appcasa-widget-1.0.1.apk` en tu móvil Android.
3. Ábrelo. Android pedirá permitir la instalación de apps de esta fuente (es normal en APK descargados fuera de Google Play); actívalo y pulsa **Instalar**.
4. Abre la app **AppCasa Widget** en el cajón de aplicaciones.

> **Actualizaciones:** todas las versiones se firman con la misma clave fija (`android/keystore/appcasa-widget.p12`), así que para actualizar basta con descargar el APK nuevo e instalarlo encima: se conservan la sesión, la cuenta y el widget. No está en Google Play. Si tenías instalada la versión **1.0.0**, que se firmó con una clave temporal, desinstálala una vez e instala la 1.0.1; a partir de ahí las siguientes se instalan encima.

## Conectar con el NAS

1. Escribe la **dirección de tu NAS**:
   - En casa: `http://IP-DEL-NAS:8080` (por ejemplo `http://192.168.1.50:8080`).
   - Con Tailscale: `https://appcasa.tu-red.ts.net`.
   - Si no escribes `http://` o `https://`, la app añade `http://`.
2. Pulsa **Ver cuentas**. Aparecerán todas las cuentas activas (hijos primero y padres después).
3. Elige tu nombre:
   - **Hijo/a:** escribe tu **PIN de 4 números**.
   - **Padre/madre:** escribe tu **contraseña**.
4. Pulsa **Entrar y guardar**. La app guarda la cookie de sesión (dura 90 días) y el widget ya puede pedir los datos.

Si cambias el PIN o la contraseña, si cierras sesión desde la PWA o si la sesión caduca, el widget mostrará «Sesión caducada». Ábrelo o toca sobre él y vuelve a entrar.

## Añadir el widget a la pantalla de inicio

1. Mantén pulsado un hueco libre de la pantalla de inicio.
2. Elige **Widgets** (en Nothing OS también aparece como **Widgets** en el menú del launcher).
3. Busca **AppCasa** y arrástralo a la pantalla de inicio.
4. Si ya habías iniciado sesión, se añade directamente. Si es la primera vez, se abre la pantalla de configuración.

### Pequeño y grande

El widget cambia solo según su tamaño:

- **Pequeño (2 × 2):** el importe de hoy y una línea de resumen.
- **Grande (4 × 2 o más):** cabecera con botón **↻** (actualizar) y **⚙** (cambiar de cuenta), importe principal y lista.

Para cambiar de tamaño, mantén pulsado el widget, suelta y arrastra los puntos de las esquinas. En un widget de una sola fila de alto se ve la cabecera y el importe; si lo haces más alto aparecen más filas de la lista.

### Qué muestra según la cuenta

| Cuenta | Widget pequeño | Widget grande |
|---|---|---|
| **Hijo/a** | Lo ganado hoy, lo del mes y tareas hechas (ej. `2/3 tareas`) | Avatar y nombre, lo ganado hoy, tareas de hoy con icono, ×veces y euros, mes, pendiente y racha |
| **Padre/madre** | Total ganado hoy por todos los hijos, mes y número de hijos | Nombre de la familia, total de hoy, total del mes y cada hijo con lo de hoy y lo del mes |

- Tocar el widget abre AppCasa en el navegador (o la PWA instalada) para marcar tareas, editar días, etc.
- El botón **↻** del widget grande vuelve a pedir los datos al momento.
- El botón **⚙** del widget grande abre la app de configuración para cambiar de cuenta o de dirección.
- El widget se actualiza solo cada 30 minutos (lo mínimo que permite Android), al cambiar de tamaño y al guardar la cuenta. También al encender o reiniciar el móvil.
- Si no hay conexión con el NAS, muestra el último resumen guardado con el aviso «sin conexión». Si nunca se ha conectado, muestra un mensaje para abrir la app.

## Permisos y privacidad

- `INTERNET`: para hablar con tu NAS.
- `ACCESS_NETWORK_STATE`: no se usa para nada delicado; puede omitirse en el futuro.
- La dirección del NAS, la cookie de sesión (`casa_session`) y el último resumen se guardan en el almacenamiento privado de la app (`SharedPreferences`). No hay copia de seguridad en la nube (`allowBackup=false`).
- La app permite tráfico HTTP local (`usesCleartextTraffic=true`) para que funcione con `http://IP-DEL-NAS:8080` en la Wi-Fi de casa. Para salir de casa, usa Tailscale y la dirección `https://…ts.net`.
- Al desinstalar la app se borran esos datos del móvil. Los datos de la familia siguen en el NAS.
- El widget **no marca tareas**: solo muestra información. Para marcar, toca el widget y se abre AppCasa.

## Compilar y publicar (para desarrollo)

Requisitos: JDK 17 o superior (el flujo de GitHub usa Java 21) y el SDK de Android (Android Studio o las herramientas de línea de comandos). Gradle se descarga solo con el wrapper incluido.

```bash
cd android
./gradlew :app:assembleRelease
```

El APK firmado queda en `android/app/build/outputs/apk/release/app-release.apk`. Para desarrollo también sirve `./gradlew :app:assembleDebug` (se firma con la clave de depuración local y no es válido para actualizar el de Releases).

En Windows (Git Bash): `./gradlew.bat :app:assembleRelease` o `cmd //c gradlew.bat :app:assembleRelease`.

La firma usa la clave fija incluida en `android/keystore/appcasa-widget.p12` (alias y contraseña: `appcasa-widget`). No es un secreto: está en el repositorio para que GitHub Actions y cualquier ordenador firmen igual. No borres ese archivo.

### Estructura

```text
android/
├─ settings.gradle.kts, build.gradle.kts, gradle.properties
├─ gradlew, gradlew.bat, gradle/wrapper/   Gradle 8.14.3
├─ keystore/
│  ├─ appcasa-widget.p12          Clave fija de firma
│  └─ README.md                   Alias, contraseña y huella SHA-256
└─ app/
   ├─ build.gradle.kts            Versión, SDK y firma de release
   └─ src/main/
      ├─ AndroidManifest.xml
      ├─ java/com/cibervanon/appcasa/widget/
      │  ├─ ConfigActivity.java       Dirección del NAS, cuentas, PIN/contraseña
      │  ├─ ApiClient.java            /api/auth/accounts, /api/auth/login, /api/auth/me, /api/home
      │  ├─ WidgetData.java           Lectura del JSON de /api/home
      │  ├─ WidgetRenderer.java       Pinta el widget pequeño o grande según rol y tamaño
      │  ├─ CasaWidgetProvider.java   AppWidgetProvider y actualización en segundo plano
      │  └─ Prefs.java                Sesión y caché privadas
      └─ res/                         Layouts del widget, filas, iconos, temas y widget info
```

### Publicar una versión del APK

El flujo `.github/workflows/android-widget.yml` compila el APK de release (firmado con la clave fija) en cada push a `main` (lo deja como artefacto del flujo) y lo publica en **GitHub Releases** cuando se sube una etiqueta que empieza por `widget-v`:

```bash
git tag widget-v1.0.1
git push origin widget-v1.0.1
```

Para una versión nueva, aumenta `versionCode` en 1, cambia `versionName` en `android/app/build.gradle.kts` y crea la etiqueta correspondiente (`widget-v1.1.0`, etc.). El APK se sube como `appcasa-widget-<versión>.apk` y se instala encima del anterior conservando la sesión.

> **Pendiente de probar en un móvil real:** el APK compila y se ha revisado su manifiesto, pero en el equipo de desarrollo no hay ningún Android ni emulador con Nothing OS, así que la instalación y el aspecto final del widget en la pantalla de inicio hay que verlos en tu Nothing. Si algo falla, dime qué muestra o envía una captura y lo ajusto.

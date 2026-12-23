# AppCasa Widget

Widget para Android y Nothing OS que muestra el resumen de AppCasa en la pantalla de inicio.

## Novedades de la 1.0.1

- **Firma fija:** todas las versiones del APK se firman con la misma clave. Las versiones nuevas se instalan encima de las anteriores sin desinstalar y conservan la sesión y la configuración del widget.
- Si tenías instalada la **1.0.0** (firmada con una clave temporal), desinstálala una vez e instala la 1.0.1. A partir de la 1.0.1 las siguientes actualizaciones se instalan encima.

## Funciones

- **Pequeño y grande:** añade el widget y estíralo con el dedo para cambiar de tamaño.
- **Según la cuenta:**
  - Padre o madre: resumen de toda la familia (total de hoy, mes y cada hijo/a).
  - Hijo o hija: sus tareas de hoy, lo que lleva ganado, su mes y lo pendiente.
- **Tema oscuro** con acentos rojos, pensado para Nothing OS.
- **Botón ↻** para actualizar al momento y **⚙** para cambiar de cuenta (en el widget grande). Tocar el widget abre AppCasa.
- Si no hay conexión, muestra el último resumen guardado con el aviso «sin conexión».

## Instalación

1. Descarga el APK y ábrelo en el móvil. Si Android lo pide, permite instalar apps de esta fuente.
2. Abre la app **AppCasa Widget**.
3. Escribe la dirección de tu NAS (`http://IP-DEL-NAS:8080` o tu dirección HTTPS de Tailscale) y pulsa **Ver cuentas**.
4. Elige tu nombre, escribe tu contraseña o PIN y pulsa **Entrar y guardar**.
5. Mantén pulsado en la pantalla de inicio → **Widgets** → **AppCasa**. Arrástralo a la pantalla y estíralo para hacerlo grande o pequeño.

## Notas

- Funciona junto con la PWA: los datos son los mismos y viven en tu NAS.
- Es un APK firmado con la clave fija del proyecto, pensado para instalar en casa (no está en Google Play).
- La sesión se guarda en el almacenamiento privado de la app. Si cambias el PIN o la contraseña, vuelve a entrar desde la app del widget.

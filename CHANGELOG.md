# Historial de cambios

## 1.3.1 — 24 de diciembre de 2026

### Mejorado

- **Vitrina de logros en cuadrícula:** los 32 logros dejan de aparecer apilados uno debajo de otro y pasan a una cuadrícula de medallas (**3 columnas en móvil, 4 en escritorio**), con barra de progreso global en la tarjeta de rachas, filtro segmentado (`Todos / Hechos / Pendientes`) y hoja de detalle al tocar cualquier medalla.
- **Pantalla Hoy más clara y motivadora:** barra de progreso diaria dentro de la tarjeta principal, iconos en las acciones rápidas y subtotal ganado visible en cada tarea completada (`+4,00 €`).
- **Mapa de calor equilibrado:** tamaño máximo contenido en escritorio para que no se deformen las casillas del calendario.
- **Espaciado y jerarquía visual:** separación consistente entre secciones en todas las páginas, bordes sutiles en tarjetas (mejor contraste en modo oscuro), pestaña activa destacada en la barra inferior móvil, mejor ajuste de subtareas y botones semanales táctiles de 40 px.
- **Corrección visual:** sombra corregida en el botón `+` de las tareas pendientes.

## 1.3.0 — 24 de diciembre de 2026

### Añadido

- **Tareas semanales con revisión de padres:** nuevo tipo **Semanal** en **Tareas** (editable, pausable, ordenable y borrable como las demás). En **Hoy** aparecen en «Retos semanales» y el administrador las marca **Cumplida** o **No cumplida**. Se pagan en el **mes del domingo** de esa semana; si ese mes está cerrado la revisión queda bloqueada.
- **Tareas con subtareas:** una tarea diaria o especial puede tener hasta 12 subtareas. En **Hoy** se marcan con casillas y muestran el progreso; al completar la última, la tarea se completa y se paga **automáticamente una sola vez** (sigue contando como 1 tarea para rachas y logros).
- **Tareas especiales:** tareas puntuales para una fecha concreta, destacadas en **Hoy** con etiqueta **Especial**. Al crearlas se avisa a los hijos y al completarlas se avisa a los administradores.
- **Plantillas de tareas:** catálogo con paquetes listos (limpieza del baño, cocina, mesa, cuarto semanal, ropa, ayuda especial) que rellenan el formulario antes de guardar.
- **Ánimos de padres:** botón rápido «Enviar ánimo» (👍 👏 ❤️ ⭐ 💪 🎉 🔥 🙌) en **Hoy**; al hijo le aparece una tarjeta celebratoria que puede cerrar.
- **Logros ampliados de 12 a 32:** rachas de 14, 60, 100 y 365 días; 500 y 1.000 tareas; doble esfuerzo ×5, multitarea, gran día, día redondo ×5 y ×10, finde completo, semana fuerte, mes activo, semanal lúdica y constancia semanal, ahorrador/a, meta grande, coleccionista, leyenda de casa… Con filtros en **Metas** (Todos / Conseguidos / Pendientes).
- **Mapa de calor mensual:** cuadrícula de días en **Mes → Resumen** con intensidad según las tareas de cada día; al tocar un día se abre su edición (administradores) o «Día a día».
- **Acciones rápidas en Hoy:** filtro «Solo pendientes», «Enviar ánimo», acceso a **Tareas** y **Mapa del mes**.
- **Accesibilidad básica:** foco de teclado visible, áreas táctiles de 44 px y opciones «Texto más grande» y «Alto contraste» por dispositivo en **Ajustes**.
- **Notificaciones configurables:** cada usuario puede activar o desactivar avisos de recordatorio diario, tareas especiales, ánimos y tareas semanales; los administradores ajustan además los avisos globales de tareas especiales y el recordatorio de revisión dominical (con su hora).

### Corregido

- Al activar notificaciones se garantiza la inicialización de las claves VAPID aunque el servidor se haya reiniciado.
- El recordatorio diario ya no depende de coincidir al segundo con el minuto configurado y puede activarse para administradores.
- Tocar una notificación push navega a la dirección indicada (`url`) dentro de la app.
- Las tareas semanales no se mezclan con el contador diario ni rompen rachas/logros diarios.

## 1.2.0 — 24 de diciembre de 2026

### Añadido

- **Los padres y madres también pueden ganar propinas:** en **Familia**, al crear o editar un administrador hay un interruptor **«También gana propinas»**. Al activarlo, esa persona aparece en **Hoy** como uno más, marca sus tareas y lo que gana se suma a su **saldo** (la hucha).
  - Tiene su propia tarjeta en **Dinero** (pagos, bonificaciones y descuentos), puede crear **metas** y consigue **logros**, igual que los hijos.
  - Aparece también en **Mes**, comparativa, historial anual, PDF, CSV y widget.
  - Se puede desactivar cuando se quiera: deja de aparecer en las listas, pero conserva su historial.
  - Los hijos siguen ganando siempre; esta opción es solo para administradores. Los recordatorios push siguen siendo solo para los hijos.
- En **Ajustes → Instalar en el móvil** la hoja ahora explica, si entras por `http://`, que el navegador solo deja crear un acceso directo y que para instalar la app de verdad hace falta la dirección `https://` (Tailscale).

## Widget Android 1.0.1 — 23 de diciembre de 2026

### Cambiado

- **Firma fija del APK:** se ha creado la clave `android/keystore/appcasa-widget.p12` y el flujo de GitHub ahora compila `assembleRelease` firmado con ella. Las versiones nuevas se instalan encima de las anteriores sin desinstalar y conservan la sesión y la configuración del widget.
- Si se tenía instalada la 1.0.0 (clave temporal), hay que desinstalarla una vez; a partir de la 1.0.1 las actualizaciones se instalan encima.

## Widget Android 1.0.0 — 23 de diciembre de 2026

### Añadido

- **App Android aparte para el widget de Nothing OS / Android** (`android/`), publicada como APK en GitHub Releases (`widget-v1.0.0`).
- Widget **pequeño** (2 × 2) y **grande** (4 × 2 o más) que se adapta al tamaño al estirarlo; tema oscuro con acento rojo.
- Contenido según la cuenta: **padre/madre** ve el resumen de toda la familia y cada hijo/a; **hijo/a** ve lo ganado hoy, su mes, lo pendiente y sus tareas de hoy con ×veces y euros.
- Pantalla de conexión con el NAS: dirección, lista de cuentas, contraseña o PIN, sesión guardada 90 días, botón ↻ para actualizar y ⚙ para cambiar de cuenta en el widget grande. Tocar el widget abre AppCasa.
- Caché del último resumen para mostrar el widget sin conexión y aviso de sesión caducada.
- Flujo `.github/workflows/android-widget.yml`: compila el APK en cada push a `main` y lo publica en GitHub Releases con etiquetas `widget-v*`.
- Guía [docs/ANDROID-WIDGET.md](docs/ANDROID-WIDGET.md).

## 1.1.1 — 23 de diciembre de 2026

### Corregido

- **Arranque en Docker:** `Error: unable to open database file` cuando la carpeta `data` del NAS pertenece a otro usuario. Ahora el contenedor arranca como root solo un momento, ajusta el propietario de `/data` al usuario `node` y ejecuta el servidor con ese usuario. Si el sistema de archivos no permite el cambio, arranca como root. También muestra un mensaje más claro si la base de datos no se puede abrir.

### Añadido

- **Actualización automática en el NAS:** `docker-compose.ghcr.yml` y `docker-compose.tailscale.yml` incluyen Watchtower, que cada noche a las 04:00 actualiza el contenedor `appcasa` si hay una imagen nueva. Solo se actualiza AppCasa y los datos no se tocan. Se puede quitar borrando el servicio `watchtower`.
- `pull_policy: always` en el servicio `appcasa` para que «Re-desplegar» descargue siempre la última imagen.

### Cambiado

- **Galería del README uniforme:** todas las capturas de móvil miden 780 × 1688 (pantalla completa, sin páginas largas de distinta altura) y las de escritorio 1280 × 860. La galería se organiza en filas de 4 y 2 columnas.

## 1.1.0 — 23 de diciembre de 2026

### Añadido

- **Mi perfil:** cada persona elige su **personaje** (48 avatares: caras, animales, héroes y aficiones), puede escribir otro emoji y elige su **color**. Botón «Sorpréndeme» para elegir al azar. Se actualiza al momento en la app y en la pantalla de entrada.
- **Cambiar mi PIN:** los hijos pueden cambiar su PIN desde Ajustes pidiendo el actual; se cierran las demás sesiones abiertas. Los administradores siguen cambiando su contraseña.
- **Familia:** más personajes disponibles para asignar y cierre de las sesiones del hijo cuando un administrador le cambia el PIN.
- **Pruebas:** nueva batería de familia numerosa (5–6 hijos y 3 administradores) con permisos, límites, concurrencia y totales; prueba de interfaz con 25 comprobaciones sobre personajes, PIN y roles.
- **Guía del NAS ampliada** paso a paso, con la imagen `ghcr.io/cibervanon/appcasa:latest` ya lista.

### Corregido

- El foco podía saltar al panel al escribir en cualquier hoja modal (nombres, PIN, tareas, notas…). Ahora la hoja solo se enfoca al abrirse y nunca roba el foco a un campo que se está escribiendo.

### Cambiado

- Versión 1.1.0. Los compose de GHCR y Tailscale apuntan directamente a `ghcr.io/cibervanon/appcasa:latest`.

## 1.0.0 — 23 de diciembre de 2026

Primera versión completa.

### Añadido

- **Servidor** Node 24 + Express 5 + SQLite integrado, con sesiones, roles (2 administradores e hijos), límite de intentos y auditoría.
- **Tareas y propinas:** lista única para todos, tarifas editables (Lavadora 4 €, Lavavajillas 3 €, Limpieza del suelo 4 € de serie), una marca por hijo/tarea/día con cantidad ×1..×20, tarifa congelada por marca y recálculo opcional en meses abiertos.
- **Mes:** resumen por hijo, vista día a día, edición de cualquier día por administradores, comparativa entre hijos, cierre con foto fija y reapertura.
- **Dinero:** pagos cuando se quiera, bonificaciones y descuentos, saldo pendiente e historial anual.
- **Metas de ahorro** por hijo con progreso sobre el pendiente.
- **Rachas y 12 logros**, con modo vacaciones que no rompe rachas.
- **Recordatorios push** diarios a hijos que no han marcado tareas, con aviso de prueba.
- **Exportar** a CSV (Excel) y PDF para imprimir.
- **PWA instalable:** pantalla completa, iconos, modo sin conexión con cola de cambios idempotente, deshacer, y botón «Buscar actualizaciones» / «Actualizar ahora» sin reinstalar.
- **Diseño** tipo Apple, móvil primero, escritorio con barra lateral, temas claro, oscuro y automático.
- **Copias de seguridad** automáticas diarias (retención 14) y manuales; script para restablecer contraseñas/PIN desde el NAS.
- **Docker** multi-etapa, `docker-compose.yml`, `docker-compose.ghcr.yml`, variante con Tailscale para HTTPS y flujo de GitHub Actions que publica la imagen en `ghcr.io`.
- **Documentación:** README con capturas, guía de instalación en el NAS (DXP4800 Plus / UGOS Pro), guía de uso, privacidad, desarrollo y este historial.

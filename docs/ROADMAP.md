# Mapa de evolución de AppCasa (borrador)

> **Esto es un documento de planificación.** Las fases 1 a 6 son ideas futuras, salvo las partes marcadas como «✅ Hecho» o incluidas en «Punto de partida». Última revisión: AppCasa 1.3.0.

Última revisión: 24 de diciembre de 2026 (AppCasa 1.3.0 + Widget Android 1.0.1).

## Punto de partida (ya implementado)

- **Tareas y propinas:** lista única de tareas, marcas ×1..×20, tarifa congelada por marca, recálculo opcional de meses abiertos, cierre y reapertura de mes con foto fija.
- **Roles:** administradores (padre/madre) e hijos; los hijos marcan solo lo suyo y ven lo de los hermanos; los administradores corrigen cualquier día.
- **Dinero:** pagos, bonificaciones y descuentos, saldo pendiente, metas de ahorro, historial anual.
- **Motivación:** rachas, 32 logros, ánimos de padres, mapa de calor mensual, modo vacaciones, recordatorios push configurables.
- **Organización (v1.3.0):** tareas diarias, semanales (el padre/madre revisa el domingo y se paga en el mes del domingo), especiales para una fecha, subtareas (cuentan como 1 tarea), plantillas y acciones rápidas en Hoy.
- **Accesibilidad:** foco visible, áreas táctiles de 44 px, texto más grande y alto contraste por dispositivo.
- **Perfil:** 48 personajes, emoji propio, color, cambio de PIN propio y cambio de PIN de hijos por un administrador.
- **App:** PWA instalable, modo sin conexión con cola, temas claro/oscuro, exportar CSV/PDF, copias automáticas diarias (14), auditoría, registro de actividad.
- **NAS:** Docker (imagen pública en GHCR), actualización nocturna con Watchtower, HTTPS opcional con Tailscale, salud del contenedor.
- **Widget Android / Nothing OS:** app aparte con widget pequeño (2 × 2) y grande (4 × 2 o más), contenido según rol, caché sin conexión, firma fija para actualizar encima.

## Brújula: principios para decidir

1. **Que ayude de verdad, no que dé trabajo.** Cada función nueva no debe añadir tareas mentales a los padres ni presión a los hijos.
2. **Refuerzo positivo.** Nada de castigos, rankings públicos ni «has perdido tu racha» dolorosos. Los logros premian lo que se hace, no castigan lo que falta.
3. **Privacidad primero.** Todo sigue viviendo en el NAS. Sin cuentas en la nube, sin anuncios, sin rastreadores. Si algo usa un tercero (notificaciones, Tailscale), debe ser opcional y explicado.
4. **Opcional y reversible.** Las funciones de juego y de dinero se pueden activar o desactivar por familia.
5. **Simple para un niño de 8 años y para un adulto con prisa.** Si una pantalla necesita explicación, está mal diseñada.
6. **Que funcione sin conexión y sin móvil.** El NAS manda; la PWA y el widget se adaptan.

## Mapa visual

```text
FASE 0  Base actual ........................ v1.3.0 + Widget 1.0.1
   │
FASE 1  Consolidar ......................... accesibilidad hecha; quedan pulido del widget, estado del NAS e idiomas
   │
FASE 2  Constancia y juego ................. 32 logros, ánimos y mapa de calor hechos; quedan retos semanales, niveles, racha familiar
   │
FASE 3  Organización ....................... semanales, subtareas, especiales y plantillas hechas; quedan tareas por días, rotaciones, calendario, fotos
   │
FASE 4  Dinero y autonomía ................. metas con aportes, paga automática, informes, recibos
   │
FASE 5  Familia y accesos .................. varias familias, abuelos, roles finos, avisos a padres
   │
FASE 6  Ecosistema ......................... Home Assistant, calendario, Wear OS, iOS, copias remotas, passkeys
```

Cada fase presupone la anterior. Dentro de cada fase, las ideas están ordenadas de más recomendable a menos.

---

## Fase 1 — Consolidar lo que ya hay

Objetivo: pulir lo existente antes de añadir cosas nuevas. Es donde más se nota el esfuerzo con menos riesgo.

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **Acciones rápidas en el widget** | Botón +1 en las tareas del widget (y deshacer) usando la API existente | Hijos (y padres por hijo) | Alto | Medio | Requiere `POST /api/entries/increment` con `opId`, botones por tarea y refresco; cuidado con toques accidentales |
| **Widget de padres con hijo elegido** | Elegir qué hijo muestra el widget pequeño o usarlo como «familia» | Padres | Medio | Medio | Guardar preferencia por widget |
| **Aviso de mes cerrado y vacaciones en el widget** | Mostrar «mes cerrado» o «vacaciones» en la línea de resumen | Todos | Medio | Bajo | Ya viene en `/api/home` |
| **Accesibilidad** | Texto más grande, alto contraste, foco visible, etiquetas para lectores de pantalla, menos animación si el sistema lo pide | Todos, sobre todo abuelos y peques | Alto | Medio | ✅ Hecho en 1.3.0 (texto grande, alto contraste, foco visible y áreas táctiles de 44 px) |
| **Estado del NAS en Ajustes** | Versión, última copia, espacio libre, última actualización, estado de Watchtower | Padres | Medio | Bajo | Endpoint nuevo de solo lectura para administradores |
| **Recordatorio de copia externa** | Aviso mensual si no se ha copiado `data` a un USB u otro equipo | Padres | Medio | Bajo | Solo un recordatorio; la copia real se hace con UGOS Backup |
| **Aviso de nueva sesión** | Aviso en Ajustes y push opcional cuando se abre sesión en un dispositivo nuevo | Padres | Medio | Bajo | Ayuda si un móvil se pierde |
| **Cerrar todas las sesiones** | Botón «cerrar sesión en todos los dispositivos» | Todos | Medio | Bajo | Ya se hace al cambiar PIN/contraseña; falta el botón explícito |
| **Idiomas** | Español, catalán, inglés, gallego/euskera si apetece | Familias no castellanohablantes | Medio | Medio | Textos centralizados; el servidor ya devuelve mensajes en español |
| **Buscador y filtros de auditoría** | Filtrar registro de actividad por persona, tipo y fecha | Padres | Bajo | Bajo | Útil cuando hay meses de historial |

---

## Fase 2 — Constancia y juego

Objetivo: que marcar tareas apetezca sin convertirlo en una competición estresante. Todo opt-in y sin castigos.

### Más logros (✅ implementados en 1.3.0: 32 logros)

Ya hay **32 logros** implementados: Primera tarea, Doble esfuerzo, Doble esfuerzo ×5, Multitarea, Gran día, Día redondo, Día redondo ×5 y ×10, Finde completo, Semana fuerte, Primera semanal, Constancia semanal, Racha de 3, 7, 14, 30, 60, 100 y 365 días, 10, 50, 100, 250, 500 y 1.000 tareas, Mes activo, Mes de 30, Meta cumplida, Ahorrador/a, Meta grande, Coleccionista y Leyenda de casa.

Pendientes de una versión futura: los familiares de equipo, Madrugón, Última hora, A tiempo, Ayuda extra, Vuelta al cole y medallas por tarea.

Propuesta para ampliar a más de 30. Los marcados como «familiar» serían compartidos por toda la casa; el resto, individuales.

| Logro propuesto | Cómo se consigue | A quién motiva |
|---|---|---|
| Racha de 14 días 🔥 | 14 días seguidos marcando algo | Hijos constantes |
| Racha de 60 días 🔥 | 60 días seguidos | Constancia a medio plazo |
| Racha de 100 días 💯 | 100 días seguidos | Hito grande |
| Racha de 365 días 👑 | Un año entero | Hito legendario |
| 500 tareas 🧱 | 500 tareas acumuladas | Hijos veteranos |
| 1.000 tareas 🏗️ | 1.000 tareas acumuladas | Largo plazo |
| Doble esfuerzo ×5 ⚡ | Dos o más tareas el mismo día en 5 días distintos | Hijos activos |
| Día redondo ×5 🏡 | Todas las tareas activas, 5 días distintos | Responsabilidad |
| Día redondo ×10 🌟 | Todas las tareas activas, 10 días distintos | Responsabilidad |
| Día redondo ×25 🧹 | Todas las tareas activas, 25 días distintos | Hábito consolidado |
| Finde completo 🎉 | Marcar tarea sábado y domingo | Constancia en fin de semana |
| Madrugón ☀️ | Marcar antes de las 09:00 (10 veces) | Rutinas de mañana |
| Última hora 🌙 | Marcar después de las 21:00 (10 veces) | Quien hace tareas de noche |
| Multitarea 🎯 | Tres tareas distintas el mismo día | Variedad |
| Gran día 🚀 | Cinco tareas o más en un solo día | Esfuerzo puntual |
| Semana fuerte 💪 | 15 tareas en 7 días | Esfuerzo semanal |
| Mes activo 📆 | 20 días distintos con tareas en un mes | Constancia mensual |
| Mes redondo 🏅 | 30 días con tareas en un mes | Mes perfecto |
| Seis meses activos 🗓️ | Al menos una tarea cada mes durante 6 meses | Perseverancia |
| Ahorrador/a 🐖 | Tres metas cumplidas | Ahorro |
| Meta grande 💰 | Completar una meta de 100 € o más | Ahorro |
| Coleccionista 🎖️ | Desbloquear 10 logros | Progreso |
| Leyenda de casa 🏆 | Desbloquear 25 logros | Largo plazo |
| Especialista 🧺 | 25 veces una misma tarea (medalla por tarea: 10 bronce, 25 plata, 50 oro) | Especialización |
| Racha en equipo 👨‍👩‍👧‍👦 (familiar) | Todos los hijos marcan algo el mismo día, 5 veces | Colaboración |
| Semana en equipo (familiar) | Todos los hijos suman 5 o más tareas en una semana | Familia |
| Mes en equipo (familiar) | Todos los hijos suman 20 o más tareas en un mes | Familia |
| A tiempo 📌 | 10 días marcados antes de la hora del recordatorio | Autonomía |
| Ayuda extra 🤝 | 5 tareas extra aprobadas por un padre/madre | Iniciativa (requiere Fase 3) |
| Vuelta al cole 🎒 | Marcar tarea el primer día lectivo de septiembre | Estacional (opcional) |

Reglas propuestas: los logros no se pierden nunca; los familiares no comparan hijos; los de tiempo («Madrugón», «A tiempo») se pueden desactivar si generan ansiedad; nada de logros negativos.

### Otros incentivos

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **Niveles y experiencia** | Nivel individual por tareas y constancia (sin ranking público) | Hijos | Medio | Bajo | Subir de nivel desbloquea marcos de avatar |
| **Retos semanales** | Reto familiar opcional: «esta semana todos marcamos 3 días»; recompensa simbólica | Familia | Alto | Medio | Sin premio en dinero salvo que los padres quieran |
| **Racha familiar** | Días seguidos en que **todos** los hijos marcan algo | Familia | Medio | Bajo | Se muestra aparte de la racha individual |
| **Ánimos de padres** | Un padre envía un 👍 👏 ❤️ a un hijo; le aparece un aviso bonito | Hijos y padres | Alto | Bajo | ✅ Hecho en 1.3.0 (8 ánimos, tarjeta en Hoy y notificación configurable) |
| **Congelar racha** | Un «día de descanso» al mes que mantiene la racha | Hijos | Medio | Bajo | Evita frustración por un olvido; no aplica en vacaciones (ya existen) |
| **Mapa de calor** | Cuadrícula del mes con los días marcados, estilo calendario | Hijos y padres | Medio | Bajo | ✅ Hecho en 1.3.0 (en Mes → Resumen, con intensidad por día y clic para editar) |
| **Resumen dominical** | Push opcional con lo de la semana: tareas, euros, racha y logros nuevos | Padres e hijos | Medio | Bajo | Se puede apagar |
| **Misiones sorpresa** | «Hoy toca: la tarea X suma un punto extra» (sin tocar tarifas ni meses cerrados) | Hijos | Medio | Medio | Solo puntos/medallas, nunca dinero inesperado |
| **Marcos y fondos de perfil** | Desbloquear marcos o fondos al subir de nivel o conseguir logros | Hijos | Medio | Bajo | Aprovecha los 48 personajes que ya hay |

---

## Fase 3 — Organización

Objetivo: que la lista de tareas se parezca más a la vida real (unas tareas son de lunes, otras de fin de semana, otras rotan).

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **Tareas por días de la semana** | Cada tarea se marca como diaria, ciertos días o cada X días; «Hoy» solo muestra las que tocan | Todos | Muy alto | Medio | Cambio de modelo importante: guardar regla en `tasks` y calcular el día; las tareas de serie seguirían siendo diarias por defecto |
| **Rotación entre hijos** | Asignar una tarea a un hijo por semanas (A/B) o por turnos | Padres | Alto | Medio | Una tarea puede seguir siendo de todos o rotar |
| **Calendario mensual visual** | Vista de calendario con tareas pendientes y hechas por día; tocar un día lo abre | Todos | Medio | Medio | Complementa «Día a día» |
| **Tareas extra con aprobación** | El hijo propone una tarea fuera de lista; el padre la aprueba y decide tarifa o puntos | Hijos y padres | Alto | Medio | Ideal para «ayudé a pintar la valla» |
| **Foto de prueba (opcional)** | Hasta una foto por tarea marcada; se guarda en el NAS y se borra a los X días | Padres e hijos | Medio | Alto | Ojo: privacidad, espacio en disco y peso de la app; nunca obligatoria |
| **Temporizador** | Iniciar/finalizar una tarea larga y ver tiempo empleado | Padres e hijos | Bajo | Medio | Para proyectos grandes («limpieza del garaje») |
| **Tareas semanales y especiales** | Semanales revisadas por los padres el domingo (se pagan el mes del domingo); especiales con fecha y aviso | Padres e hijos | Alto | Medio | ✅ Hecho en 1.3.0 |
| **Plantillas de tareas** | Paquetes como «Limpieza de baño» con varias subtareas | Padres | Bajo | Medio | ✅ Hecho en 1.3.0 (subtareas que cuentan como 1 tarea + plantillas) |
| **Recordatorios por hora y tarea** | Diferentes horas según el hijo o el tipo de tarea | Padres e hijos | Medio | Medio | Hoy hay una hora global |
| **Modo cocina / tablet** | Pantalla grande para una tablet fija: Hoy, tareas y quién falta, sin sesión que caduque | Familia | Medio | Medio | Bloquear en modo kiosco con cuenta concreta |
| **Vacaciones por hijo** | Que un hijo de viaje no rompa su racha mientras el resto sigue | Familias separadas | Bajo | Bajo | Hoy el modo vacaciones es global |

---

## Fase 4 — Dinero y autonomía

Objetivo: que el dinero sea claro y transparente para todos.

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **Metas con aportes** | El hijo puede «apartar» parte de su saldo pendiente a una meta y ver el progreso real | Hijos | Alto | Medio | Distinto de «comprar»: el dinero sigue pendiente de cobro |
| **Paga automática** | Pagar una cantidad fija cada semana o mes y registrar el pago automáticamente | Padres | Alto | Medio | Requiere ajustes por hijo; sigue siendo un registro, no mueve dinero real |
| **Interés o bono de padres** | Los padres definen un 5–10 % extra si la meta se cumple antes de una fecha | Hijos y padres | Medio | Bajo | Se registra como ajuste; nunca sobre meses cerrados |
| **Recibo de pago** | PDF o enlace para ver el pago (fecha, importe, nota, quién lo hizo) | Todos | Bajo | Bajo | |
| **Informe mensual** | PDF/imprimible con total por hijo, evolución anual y pendiente; envío opcional a los padres al cerrar el mes | Padres | Medio | Bajo | |
| **Límite o presupuesto** | Aviso a los padres si un hijo supera X € pendientes en el mes | Padres | Bajo | Bajo | Solo aviso |
| **Redondeo a meta** | Al registrar un pago, apartar el cambio a una meta | Hijos | Bajo | Medio | Divertido, poco prioritario |
| **Historial de tarifas visible** | Ver qué tarifa tenía cada tarea y cuándo cambió, también para hijos | Todos | Medio | Bajo | Hoy ya se congela la tarifa, pero no se explica fácilmente |

---

## Fase 5 — Familia y accesos

Objetivo: más personas y más situaciones sin complicar la app.

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **Varias familias en un NAS** | Espacios separados (por ejemplo, primos o dos pisos) con cuentas y datos aislados | Familias extensas | Medio | Alto | Cambio profundo de tablas y sesiones; solo si se comparte NAS |
| **Cuenta de abuelos / solo lectura** | Rol que ve resumen y logros, sin marcar ni editar | Abuelos y familiares | Medio | Medio | Muy pedido y fácil de entender |
| **Roles finos** | Administrador total, padre/madre editor, lector | Familias con tutores | Bajo | Medio | Hoy ya hay admin e hijo |
| **Aviso al cerrar mes** | Push a los padres cuando el mes se cierra y cuando queda pendiente de cerrar | Padres | Medio | Bajo | |
| **Invitación por QR** | Invitar a otro adulto o crear un hijo escaneando un código temporal | Padres | Bajo | Medio | Caduca y se puede revocar |
| **Notas con respuesta** | El hijo explica algo en una tarea y el padre puede responder | Todos | Bajo | Medio | Hoy hay notas, sin respuesta |
| **Calendario familiar** | Planear vacaciones, día de paga y tareas extra en un solo sitio | Todos | Medio | Medio | Relacionado con ICS en Fase 6 |

---

## Fase 6 — Ecosistema

Objetivo: conectar AppCasa con la casa sin perder el control de los datos.

| Idea | Qué incluye | A quién favorece | Impacto | Esfuerzo | Notas |
|---|---|---|---|---|---|
| **API token de solo lectura** | Token para Home Assistant, Grafana o un panel propio: totales de hoy/mes sin sesión de usuario | Padres aficionados | Medio | Medio | Solo lectura, revocable, nunca permite marcar ni ver contraseñas |
| **Calendario ICS** | Suscripción de solo lectura con tareas que tocan por día | Todos | Medio | Medio | Depende de tareas por días (Fase 3) |
| **Wear OS** | Tile o complicación: hoy y botón +1 en el reloj | Hijos con reloj | Bajo | Alto | Proyecto Android aparte |
| **Widget para iOS** | Widget real en iPhone/iPad | Familias con iPhone | Alto | Alto | Requiere app nativa Swift y distribución fuera de la App Store; coste de pruebas alto |
| **Notificaciones por ntfy / Telegram** | Avisos alternativos si no llegan los push del navegador | Padres | Medio | Medio | Opcional; el texto sale del NAS |
| **Copia externa automática** | Copia de `casa.db` por WebDAV/SFTP a otro equipo, o integración con UGOS Backup | Padres | Alto | Medio | Muy recomendable aunque sea más de NAS que de app |
| **Copias cifradas** | Cifrar las copias con contraseña antes de guardarlas fuera | Padres | Medio | Medio | |
| **Passkeys / 2FA para administradores** | Entrar sin contraseña con passkey o código de un segundo factor | Padres | Medio | Alto | La cookie ya es HttpOnly; passkeys es el futuro |
| **Canales estable / beta** | Imagen Docker `latest` y `beta`; aviso en la app | Padres | Bajo | Bajo | Útil para probar cambios sin sorpresas |
| **Historial de versiones en la app** | Ver novedades de la versión instalada | Todos | Bajo | Bajo | Leer `CHANGELOG.md` del propio NAS |

---

## A quién favorece cada bloque

| Bloque | Hijos e hijas | Padres y madres | Familia completa |
|---|---|---|---|
| Tareas y propinas (actual) | Marcar, ver hermanos, metas | Corregir, tarifas, pagos | Transparencia y menos discusiones |
| Constancia y juego (Fase 2) | Motivación, logros, niveles | Menos recordatorios | Buen ambiente |
| Organización (Fase 3) | Saber qué toca | Repartir y rotar | Rutinas claras |
| Dinero (Fase 4) | Ahorrar y entender | Pagos y control | Educación financiera |
| Familia y accesos (Fase 5) | Abuelos implicados | Delegar y avisar | Más gente conectada |
| Ecosistema (Fase 6) | Reloj, iOS | Panel de casa, copias | Comodidad |

## Prioridades recomendadas

**Primero (quick wins, poco esfuerzo, mucho valor):**
1. Acciones rápidas en el widget (+1) y aviso de mes cerrado/vacaciones.
2. Accesibilidad básica (contraste, textos, foco, etiquetas).
3. Más logros sin cambios de modelo (rachas, tareas, días redondos, fin de semana, horas) y ánimos de padres.
4. Aviso de nueva sesión, cerrar todas las sesiones y estado del NAS en Ajustes.

**Después (cambio de modelo o más diseño):**
5. Tareas por días de la semana + rotación (es la base de casi todo lo demás de organización).
6. Metas con aportes y paga automática.
7. Retos semanales, racha familiar y niveles.

**Más adelante (proyectos grandes):**
8. Varias familias, cuenta de abuelos y roles finos.
9. API de solo lectura, ICS, copia externa automática y cifrada.
10. Wear OS / widget iOS si la familia usa esos dispositivos.

## Lo que no haría

- **Rankings públicos entre hermanos** con premios solo para el primero: puede desmotivar y generar rivalidad. Mejor logros individuales y retos de equipo.
- **Castigos por no marcar** o rachas que se pierden con mensajes de culpa. La app debe invitar, no regañar.
- **Puntos canjeables por dinero real sin control de los padres**: el dinero debe seguir siendo transparente y decidido por los padres.
- **Anuncios, analítica, cuentas en la nube ni suscripciones.** Rompe la promesa de privacidad.
- **Fotos obligatorias** o abrir la cámara sin necesidad: más peso, más privacidad que cuidar y más fricción para un niño.
- **Chat libre** dentro de la app: mejor ánimos y notas cortas; para hablar ya está WhatsApp.
- **Depender de servicios externos para lo esencial.** Si cae internet, la casa debe seguir funcionando en local.

## Señales de que una función merece la pena

- Se usa sola durante varias semanas sin que los padres tengan que recordarla.
- Reduce el tiempo que los padres pasan corrigiendo o persiguiendo tareas.
- Los hijos la explican sin manual y les hace ilusión abrir la app.
- No añade pantallas nuevas a los padres ni aumenta el consumo de datos.
- Si se estropea, la app sigue sirviendo para lo básico (marcar tareas, ver dinero y cerrar el mes).

## Decisiones abiertas antes de programar

1. ¿Los retos semanales dan solo medallas o también algún euro/ajuste? Conviene decidirlo con los padres, no en el código.
2. ¿La racha debe poder «congelarse» una vez al mes? A algunos hijos les ayudará; a otros les quitará sentido a la racha.
3. ¿Las fotos de prueba se guardan en el NAS para siempre o se borran a los 7/30 días?
4. ¿Se permite que un hijo vea el dinero del hermano? Ahora sí; habría que confirmar que sigue teniendo sentido con las metas y pagos.
5. ¿Merece la pena una app nativa de iPhone solo por el widget? Puede ser mucho trabajo para poca gente.
6. ¿Cómo se protege la clave de firma del APK si el repositorio se hace privado o se comparte? Ahora es pública a propósito; si cambia, habría que guardarla como secreto y no perderla.

---

*Documento vivo: cuando se implemente una idea, se marca como hecha y se pasa al historial de cambios. Nada de esta lista es una promesa de plazo.*

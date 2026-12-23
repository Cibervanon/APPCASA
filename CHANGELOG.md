# Historial de cambios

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

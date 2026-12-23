# Seguridad

AppCasa es una app privada para una familia. Si encuentras un problema de seguridad, no lo publiques en un Issue con datos reales: escribe a quien mantenga el repositorio (o abre un aviso privado en GitHub, *Security → Report a vulnerability*).

Incluye, si puedes: qué pasa, cómo reproducirlo y qué versión usas (la ves en **Ajustes → Buscar actualizaciones**).

## Resumen de protecciones

- Contraseñas de administrador (8+ caracteres) y PIN de hijos (4 números) guardados con **scrypt** y sal aleatoria; nunca en claro.
- Sesiones con cookie `HttpOnly`, `SameSite=Lax`, 90 días deslizantes; se invalidan al cerrar sesión o cambiar la clave.
- Límite de 8 intentos fallidos por 10 minutos.
- Comprobación de rol y propiedad en cada ruta; protección CSRF con cabecera propia y validación de `Origin`/`Referer`.
- CSP estricta, sin scripts ni recursos de terceros, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`.
- Sin registro público: las cuentas las crea un administrador.
- Copias diarias locales y registro de actividad.

Detalles y límites en [docs/PRIVACIDAD.md](docs/PRIVACIDAD.md).

# Seguridad

## Cómo reportar una vulnerabilidad

Si encuentras un problema de seguridad, no abras un issue público. Usa la opción **Security → Advisories → Report a vulnerability** de este repositorio en GitHub para reportarlo en privado.

Incluye los pasos para reproducirlo, el archivo afectado y el impacto esperado.

## Notas de despliegue

- La app incluye cuentas propias (correo/contraseña y Google), roles (`admin`, `editor`, `viewer`) y sesiones con cookie `HttpOnly`/`SameSite=Lax`.
- **Anti-bots:** el registro e inicio de sesión con correo exigen un reto matemático de un solo uso (tabla `auth_challenges`, vence a los 10 minutos). En producción configura además `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`; si falta el secreto, esas rutas responden `503` (falla cerrado). `DEV_BYPASS_TURNSTILE=true` solo se acepta en `localhost`/`127.0.0.1`.
- El primer usuario registrado es administrador. Define `ADMIN_EMAILS` para designar administradores adicionales al entrar con Google (solo aplica a correos verificados por Google).
- El endpoint `/mcp` exige un token por usuario aprobado para opciones avanzadas o el `MCP_TOKEN` global heredado; sin ninguno configurado responde `503`.
- Las opciones avanzadas (MCP/IA y creación de tokens) requieren aprobación explícita de un administrador.
- Nunca subas archivos `.dev.vars`, `.env` ni respaldos JSON con tus datos reales al repositorio.

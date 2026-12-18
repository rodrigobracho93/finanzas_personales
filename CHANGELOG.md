# Changelog

## [No publicado]

- La app queda en **modo solo guaraníes (`Gs`)**: se eliminan el selector de moneda, los dólares, el tipo de cambio y los campos en dólares de cuentas y tarjetas. Los presupuestos existentes se migran a `PYG` y los montos antiguos en USD se ignoran.
- **PWA instalable** en Android, iPhone/iPad, Windows, macOS, Linux y ChromeOS: manifiesto completo, service worker con caché básica sin conexión, íconos, accesos directos, botón «Instalar app» con instrucciones por dispositivo y áreas seguras para móviles.
- Cuentas de usuario con registro e inicio de sesión por correo/contraseña y por Google, sesiones con cookie `HttpOnly`.
- Roles (`admin`, `editor`, `viewer`): administración de usuarios, suspensión de cuentas y protección del último administrador.
- Aprobación del administrador para opciones avanzadas: conexión MCP/IA y tokens MCP por usuario (revocables, con scopes según el rol).
- Protección anti-bots con código de seguridad matemático visible (suma/resta de un solo uso), Cloudflare Turnstile (obligatorio en producción para correo/contraseña), rate limiting específico de autenticación y honeypot.
- Botón para mostrar u ocultar la contraseña en el inicio de sesión y registro.
- Manual de usuario dentro de la app (sección Ayuda) y en `docs/MANUAL_DE_USUARIO.md`.
- Paleta ampliada a 12 colores de acento; el color elegido se guarda en la cuenta de cada usuario (D1) y se aplica al iniciar sesión en cualquier dispositivo.
- Soporte para el guaraní paraguayo (`PYG`) como moneda principal: formato `Gs. 1.234.567`, tipo de cambio orientativo inicial y etiquetas de montos adaptadas a la moneda elegida.
- Conversión de montos corregida en deudas, metas de ahorro e ingresos variables cuando la moneda principal no es el colón costarricense.
- El servidor MCP ahora informa la moneda principal real del presupuesto en lugar de asumir siempre `CRC`.

## [1.0.0] — 2026-12-15

- Primera publicación open source bajo licencia MIT.
- Presupuesto personal con perfiles de ingreso (asalariado, independiente, mixto), días de cobro, gastos reales, deudas y tarjetas bimoneda (`₡`/`$`) con límite y corte/pago, dinero actual (disponible y ahorro), metas de ahorro, patrimonio y respaldo/restauración en JSON.
- Tema automático, claro y oscuro con color de acento configurable.
- Servidor MCP (`/mcp`) con 31 herramientas CRUD, límite de cuerpo de 32 KB, bloqueo de lotes JSON-RPC y autenticación por `MCP_TOKEN`.

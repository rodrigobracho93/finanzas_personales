# Changelog

## [No publicado]

- Cuentas de usuario con registro e inicio de sesión por correo/contraseña y por Google, sesiones con cookie `HttpOnly`.
- Roles (`admin`, `editor`, `viewer`): administración de usuarios, suspensión de cuentas y protección del último administrador.
- Aprobación del administrador para opciones avanzadas: conexión MCP/IA y tokens MCP por usuario (revocables, con scopes según el rol).
- Protección anti-bots con Cloudflare Turnstile (obligatoria en producción para correo/contraseña), rate limiting específico de autenticación y honeypot.
- Soporte para el guaraní paraguayo (`PYG`) como moneda principal: formato `Gs. 1.234.567`, tipo de cambio orientativo inicial y etiquetas de montos adaptadas a la moneda elegida.
- Conversión de montos corregida en deudas, metas de ahorro e ingresos variables cuando la moneda principal no es el colón costarricense.
- El servidor MCP ahora informa la moneda principal real del presupuesto en lugar de asumir siempre `CRC`.

## [1.0.0] — 2026-12-15

- Primera publicación open source bajo licencia MIT.
- Presupuesto personal con perfiles de ingreso (asalariado, independiente, mixto), días de cobro, gastos reales, deudas y tarjetas bimoneda (`₡`/`$`) con límite y corte/pago, dinero actual (disponible y ahorro), metas de ahorro, patrimonio y respaldo/restauración en JSON.
- Tema automático, claro y oscuro con color de acento configurable.
- Servidor MCP (`/mcp`) con 31 herramientas CRUD, límite de cuerpo de 32 KB, bloqueo de lotes JSON-RPC y autenticación por `MCP_TOKEN`.

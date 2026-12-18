# Seguridad

## Cómo reportar una vulnerabilidad

Si encuentras un problema de seguridad, no abras un issue público. Usa la opción **Security → Advisories → Report a vulnerability** de este repositorio en GitHub para reportarlo en privado.

Incluye los pasos para reproducirlo, el archivo afectado y el impacto esperado.

## Notas de despliegue

- Esta versión open source corre sin sistema de cuentas propio. Si la expones en internet, protégela con Cloudflare Access u otro control de acceso.
- El endpoint `/mcp` falla cerrado (`503`) si no configuras el secreto `MCP_TOKEN` con `wrangler secret put MCP_TOKEN`.
- Nunca subas archivos `.dev.vars`, `.env` ni respaldos JSON con tus datos reales al repositorio.

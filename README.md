# Finanzas

App web de presupuesto personal para organizar tus ingresos, gastos reales, tarjetas de crédito, deudas, cuentas, ahorros y metas. Corre en local o en tu propia cuenta de Cloudflare Workers + D1, sin servicios de autenticación externos ni suscripciones.

Incluye un servidor MCP (`/mcp`) con 31 herramientas para consultar tu estado financiero o anotar movimientos desde Claude u otro cliente MCP.

![Vista del Resumen en Finanzas](docs/screenshots/resumen.png)

## Capturas

| Presupuesto | Deudas y tarjetas |
| :---: | :---: |
| ![Presupuesto](docs/screenshots/presupuesto.png) | ![Deudas y tarjetas](docs/screenshots/deudas.png) |

| Dinero y ahorros |
| :---: |
| ![Dinero y ahorros](docs/screenshots/ahorros.png) |

## Qué trae

- **Resumen:** balance mensual o quincenal, guía 50/30/20, gastado frente a lo presupuestado del mes, dinero actual (disponible hoy y ahorrado), patrimonio neto, colchón de emergencia y cuenta regresiva al próximo ingreso.
- **Moneda:** la app trabaja solo en **guaraníes paraguayos (`PYG`, `Gs`)**. Todos los montos se muestran como `Gs. 1.234.567`, sin dólares ni tipo de cambio que configurar.
- **Presupuesto:** perfiles de ingreso (asalariado, independiente o mixto), días de cobro del mes, ingresos variables basados en los últimos 3 meses completos, rubros de esenciales, ahorro del mes y lujos.
- **Gastos:** registro de gastos reales por rubro y mes, con comparación directa contra lo presupuestado.
- **Deudas y tarjetas:** préstamos y tarjetas de crédito en guaraníes, límite de crédito, crédito disponible, días de corte y pago límite, opción de pago de contado e historial de abonos con cálculo de intereses.
- **Dinero y ahorros:** cuentas separadas entre dinero disponible hoy y ahorro (solo el ahorro suma al colchón de emergencia), metas con fecha límite y bienes.
- **Perfil:** tema automático/claro/oscuro, 12 colores de acento guardados por usuario en su cuenta, y exportación e importación de respaldos en JSON.
- **Instalable (PWA):** se puede instalar como app en Android, iPhone/iPad, Windows, macOS, Linux y ChromeOS, con ícono propio, ventana independiente, accesos directos y soporte básico sin conexión.
- **Servidor MCP (`/mcp`):** 31 herramientas (lectura, creación, edición, movimiento de gastos en lote y borrado) usando Streamable HTTP.

## Stack

- Frontend: React 19, Vite, Tailwind CSS 4, Motion, Lucide
- Backend: Cloudflare Workers, Hono, D1 (SQLite), Zod
- MCP: `@modelcontextprotocol/sdk` (Streamable HTTP, stateless)

## Correr en local

Requisitos: Node.js 20 o superior.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Abre `http://localhost:5173`. La app arranca limpia, sin datos precargados. En local puedes registrarte con correo y contraseña (Turnstile se salta en `localhost` con `DEV_BYPASS_TURNSTILE=true`).

## Instalar como app (PWA)

La app incluye manifiesto (`public/site.webmanifest`), íconos y un service worker (`public/sw.js`), por lo que el navegador permite instalarla como aplicación:

- **Android (Chrome/Edge):** pulsa **Instalar app** en la barra superior o en Perfil, o abre el menú `⋮` → **Instalar app** / **Añadir a pantalla de inicio**.
- **iPhone/iPad (Safari):** **Compartir** → **Añadir a pantalla de inicio** → **Añadir**.
- **Windows, macOS, Linux o ChromeOS (Chrome/Edge):** icono de instalar en la barra de direcciones, o menú → **Instalar Finanzas**. En Safari 17+ de macOS: **Archivo → Añadir a la barra de apps**.
- **iOS/Android:** la barra superior muestra **Instalar app** cuando el navegador ofrece instalación nativa; si no, abre las instrucciones para tu dispositivo.
- **Sin conexión:** el service worker guarda lo esencial para abrir la app; para guardar cambios y autenticarte necesitas conexión.
- En producción la PWA requiere HTTPS (en `localhost` funciona en desarrollo).

## Manual de usuario

- **Dentro de la app:** sección **Ayuda** del menú, con guía rápida de 4 pasos, explicación por pantalla, preguntas frecuentes y atajos.
- **En el repositorio:** [docs/MANUAL_DE_USUARIO.md](docs/MANUAL_DE_USUARIO.md), con el manual completo paso a paso.

## Cuentas, roles y acceso

- **Registro con correo y contraseña** o **inicio de sesión con Google** (opcional, se activa con `GOOGLE_CLIENT_ID`).
- **El primer usuario registrado es administrador.** También puedes definir administradores por correo con `ADMIN_EMAILS` (se aplica a correos verificados por Google).
- **Roles:**
  - `admin`: gestiona usuarios, roles, suspensiones y aprobación de opciones avanzadas.
  - `editor`: usa la app y edita su presupuesto.
  - `viewer`: solo lectura de su presupuesto.
- **Opciones avanzadas (MCP/IA):** cada usuario necesita que un administrador apruebe sus opciones avanzadas para ver el endpoint y crear tokens MCP (máximo 5 activos). El administrador las tiene aprobadas siempre.
- **Anti-bots:** el registro e inicio de sesión con correo muestran un **código de seguridad matemático** (por ejemplo, «¿Cuánto es 2 + 8?») generado en el Worker, de un solo uso y con vencimiento de 10 minutos. En producción se exige además Cloudflare Turnstile (`TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`); si faltan, la ruta responde `503` (falla cerrado). También hay límite de intentos por IP/correo, un campo honeypot y verificación de los tokens de Google.
- **Contraseña:** el campo de contraseña incluye un botón (icono de ojo) para mostrarla u ocultarla.
- **Sesiones:** cookie `HttpOnly`, `SameSite=Lax`, segura en HTTPS, con duración de 30 días.

### Variables de entorno (`.dev.vars` en local / `wrangler secret put` en producción)

| Variable | Uso |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Client ID de OAuth 2.0 (Web) para el botón de Google. |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Claves de Cloudflare Turnstile (obligatorias en producción para correo/contraseña). |
| `ADMIN_EMAILS` | Correos separados por coma que serán admin al entrar con Google. |
| `DEV_BYPASS_TURNSTILE=true` | Solo local: salta Turnstile en `localhost`. |
| `MCP_TOKEN` | Token MCP global heredado (opcional); actúa como el primer administrador activo. |
| `DEV_BYPASS_AUTH=true` | Solo local: permite `/mcp` en `localhost` sin token. |

En Google Cloud Console crea un **ID de cliente de OAuth 2.0 (Aplicación web)** y agrega `http://localhost:5173` y tu dominio de producción en **Orígenes autorizados de JavaScript**. En Cloudflare crea un widget de Turnstile para tu dominio.

## Pruebas y compilación

```bash
npm run typecheck
npm test
npm run build
```

## Desplegar en Cloudflare Workers + D1

1. Crea una base de datos D1 en tu cuenta de Cloudflare:
   ```bash
   npx wrangler d1 create finanzas-db
   ```
2. Copia el `database_id` que te devuelve Wrangler en `wrangler.jsonc` (puedes partir de `wrangler.example.jsonc`).
3. Aplica las migraciones en la base remota:
   ```bash
   npm run db:migrate:remote
   ```
4. Configura los secretos del Worker (recomendado/obligatorio según el caso):
   ```bash
   npx wrangler secret put TURNSTILE_SITE_KEY
   npx wrangler secret put TURNSTILE_SECRET_KEY
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put ADMIN_EMAILS
   # Opcional (modo heredado para MCP):
   npx wrangler secret put MCP_TOKEN
   ```
5. Despliega:
   ```bash
   npm run deploy
   ```

> Nota: el primer usuario que se registre será administrador (hereda el presupuesto de la versión de un solo usuario si existía). Sin `TURNSTILE_SECRET_KEY` el registro/login con correo queda bloqueado en producción; el acceso con Google funciona si configuras `GOOGLE_CLIENT_ID`.

## Conectar el servidor MCP

El endpoint vive en `/mcp` y espera el encabezado `Authorization: Bearer <token>`. Cada usuario con opciones avanzadas aprobadas puede crear sus propios tokens en **Perfil → Opciones avanzadas** (se muestra una sola vez; los de rol `viewer` son de solo lectura y no se pueden crear desde la web). También se mantiene el `MCP_TOKEN` global heredado, que actúa como el primer administrador activo. En `localhost`, con `DEV_BYPASS_AUTH=true` en `.dev.vars`, funciona sin token.

Ejemplo para Claude Desktop usando `mcp-remote`:

```json
{
  "mcpServers": {
    "finanzas": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://tu-worker.workers.dev/mcp",
        "--header",
        "Authorization: Bearer TU_TOKEN_MCP"
      ]
    }
  }
}
```

Las herramientas de lectura llevan `readOnlyHint: true` y las de borrado `destructiveHint: true`. `/mcp` limita el cuerpo a 32 KB y rechaza lotes JSON-RPC.

## Licencia

[MIT](LICENSE)

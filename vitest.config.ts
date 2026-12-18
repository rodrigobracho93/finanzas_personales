import { defineConfig } from "vitest/config";

// Config aparte para no cargar el plugin de Cloudflare en las pruebas.
export default defineConfig({ test: { include: ["src/**/*.test.ts", "worker/**/*.test.ts"] } });

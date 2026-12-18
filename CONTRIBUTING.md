# Contribuir

Si encuentras un error o quieres proponer un cambio, abre un issue antes de mandar un pull request grande para ponernos de acuerdo en el enfoque.

## Flujo básico

1. Haz fork del repositorio y crea una rama desde `main`.
2. Instala dependencias y levanta el entorno local:
   ```bash
   npm install
   cp .dev.vars.example .dev.vars
   npm run db:migrate:local
   npm run dev
   ```
3. Antes de abrir el PR, verifica que todo pase limpio:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
4. Mantén los cambios enfocados en un solo tema y agrega pruebas cuando toques cálculos, validaciones o herramientas MCP.

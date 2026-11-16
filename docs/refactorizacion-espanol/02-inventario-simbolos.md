# Inventario de símbolos

La auditoría detectó 270 declaraciones de nivel superior: 148 en bibliotecas, 46 en API, 39 en páginas, 15 en componentes, 11 en tipos, 7 en pruebas y 4 auxiliares.

| Grupo | Clasificación | Tratamiento |
|---|---|---|
| Utilidades, servicios y auxiliares internos | TRADUCIBLE_LOCAL / TRADUCIBLE_MULTIMODULO | Renombrados con referencias propagadas |
| Componentes propios | TRADUCIBLE_MULTIMODULO | Traducidos cuando no definen una ruta |
| Rutas, verbos y convenciones App Router | OBLIGATORIO_FRAMEWORK | Congelados |
| Google, OAuth, NextAuth, React, Prisma, Node y Ghostscript | EXTERNO | Congelados |
| JSON de API, valores persistidos y prefijos | CONTRATO_CONGELADO | Congelados |
| Modelos/campos Prisma | TRADUCIBLE_CON_ADAPTADOR | Pendientes; requieren `@map`/`@@map` sin DDL |

Se intervinieron principalmente `admin-session.ts`, `user-creation.ts`, `user-status.ts`, `document-access.ts`, `document-storage.ts`, `pdf-server.ts`, `utils.ts`, componentes y consumidores API/pruebas.

# Matriz de dependencias

| Productor | Consumidor | Contrato | Política |
|---|---|---|---|
| NextAuth `auth.ts` | middleware, rutas y UI | sesión, JWT, rol y `accessRole` | Congelado |
| Prisma | servicios y Route Handlers | modelos/campos físicos MySQL | Congelado |
| `document-access.ts` | rutas de documentos y usuarios | autorización, credenciales y permisos | Nombres internos traducibles |
| `document-storage.ts` | rutas de documentos y RF-14 | proveedor, listado, lectura y escritura | Nombres internos traducibles |
| `pdf-server.ts` | carga y visualización | bytes PDF, contraseñas, errores HTTP | Algoritmo congelado |
| `/api/sync/config` | escritorio | `workspaces`, `policies`, `config`, `nomenclatures`, `syncedAt` | Congelado |
| `/api/sync/upload` | escritorio | `userId`, `workspaceId`, `fileName`, cifrado y destino | Congelado |
| `/api/sync/logs` | escritorio | `logs[]` y campos de auditoría | Congelado |
| componentes | Route Handlers | rutas y claves JSON | Congelado en frontera |

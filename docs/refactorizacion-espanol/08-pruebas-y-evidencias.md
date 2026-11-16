# Pruebas y evidencias

Resultados de la rama refactorizada:

| Comando | Resultado |
|---|---|
| `npm test` | 12/12 aprobadas |
| `npx tsc --noEmit` | Correcto |
| `npx prisma validate` con URL MySQL ficticia | Esquema válido |
| `npx prisma generate` | Cliente 5.22.0 generado |
| `npm run lint` | Correcto; se eliminaron los 6 errores y 12 advertencias de la base sin cambiar contratos |
| `npm run build` con configuración local ficticia | Correcto, 31 rutas generadas |

El build advierte que `middleware.ts` está deprecado en Next 16 y recomienda `proxy.ts`. No se migró porque excede la refactorización lingüística y podría alterar el control de acceso.

No hubo conexión a MySQL: la URL usada por Prisma y build apuntó a `127.0.0.1` y solo permitió validación/generación estática.

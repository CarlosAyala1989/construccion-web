# Informe de certificación F08 - Web

## Dictamen

**APROBADO CON LIMITACIONES para publicación de la rama.** El despliegue productivo permanece condicionado a cerrar los riesgos y pruebas externas descritos al final.

Base verificada: `refactor/espanol-latam-web-v01` en `861b19d85a766d633ce69b12ac116a99a209d82d`.

Commit de correcciones: `ac7e65408e41e83894f9e24ef3008af3ca1ad79f`.

## Entorno controlado

- Next.js 16.2.6, React 19.2.4, Prisma 5.22.0 y MySQL 8.0.46.
- Contenedor MySQL exclusivo `docuzen-f08-mysql`, publicado solo en `127.0.0.1:3307`.
- Bases desechables `docuzen_f08_migrate` y `docuzen_f08_adopt`; no se usaron datos productivos.
- reCAPTCHA v2 con claves oficiales de prueba y token simulado en el navegador; la validación del servidor se ejecutó contra Google.
- Evidencias visuales en `D:\Docuzen_2026\.f08-evidencias\web-login.png` y `web-dashboard.png`.

## Resultados

| Prueba | Resultado |
|---|---|
| `npm test` | 15/15 aprobadas |
| `npx tsc --noEmit` | Aprobado |
| `npm run lint` | Aprobado |
| `npx prisma validate` con `DATABASE_URL` aislada | Aprobado |
| `npm run build` | Aprobado; advertencia no bloqueante por convención `middleware` obsoleta |
| Migraciones desde base vacía | 5/5 aplicadas; `migrate diff`: sin diferencias |
| Adopción de base preexistente mediante `migrate resolve` | Aprobada; sin migraciones pendientes ni diferencias |
| E2E Playwright: login y panel | Aprobado, sin errores de consola |
| E2E módulos usuarios, espacios, políticas, bitácoras y configuración | HTTP 200 en los cinco módulos |
| `/api/sync/config` sin token/arbitrario/válido | 401 / 401 / 200 |
| `/api/sync/upload` y `/api/sync/logs` inválido/válido | 401 / 201 |
| `POST /api/logs` sin token/arbitrario/válido | 401 / 401 / 201 |
| `/api/drive/folders` sin sesión administrativa | 403 |

## Defectos comprobados y corregidos

1. `prisma migrate deploy` fallaba en una base vacía con P3018/MySQL 1146 porque no existía línea base. Se añadió una migración inicial anterior a las cuatro incrementales, sin cambiar el esquema físico final.
2. Cualquier cadena con prefijo `Bearer` accedía a `/api/sync/*`. Se centralizó un secreto `SYNC_API_TOKEN`, comparación constante, sintaxis Bearer exacta y fallo seguro 503 si no está configurado.
3. `POST /api/logs` permitía falsificar auditoría sin autenticación. Ahora usa la misma frontera de sincronización.
4. El proxy `/api/drive/folders` era anónimo y el token OAuth viajaba en la URL. Ahora exige sesión administrativa y recibe el token por `Authorization`.

El exploit original de sincronización, `Bearer cualquier-cadena`, ya no reproduce el acceso: devuelve 401. Los controles legítimos conservaron 200/201.

## Compatibilidad y publicación

- Las rutas, métodos, claves JSON y esquema Prisma final permanecen estables.
- Para una base vacía: ejecutar `npx prisma migrate deploy`.
- Para una base existente sin historial Prisma, verificar primero que coincide con `schema.prisma` y marcar las cinco migraciones con `npx prisma migrate resolve --applied <nombre>` antes de `migrate deploy`.
- Para una base que ya registra las cuatro migraciones incrementales, marcar solo `20260621000000_initial_schema` como aplicada antes del despliegue.
- Configurar `SYNC_API_TOKEN` como secreto servidor en desarrollo, preview y producción; no usar prefijo `NEXT_PUBLIC_`.

## Limitaciones y riesgos pendientes

- No se probaron credenciales ni archivos reales de Google Drive; la validación quedó limitada a permisos, errores y rutas locales.
- `cloudRefreshToken`, `cloudCredentials`, contraseñas de espacios y políticas siguen almacenados sin una capa de cifrado de aplicación demostrada. Requieren gestión de claves y plan de migración antes de un despliegue productivo con secretos reales.
- No se ejecutó un despliegue Vercel ni se modificaron variables remotas.
- La advertencia de migración de `middleware.ts` a `proxy.ts` no afecta el build actual, pero debe planificarse.

## Propuesta de publicación (no ejecutada)

```powershell
git status --short
git log --oneline --decorate -5
git push -u origin refactor/espanol-latam-web-v01
```

Después del push, abrir PR hacia la rama objetivo, exigir CI con MySQL vacío y revisión de seguridad. No se realizó push, PR, merge ni despliegue durante F08.

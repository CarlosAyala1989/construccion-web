# Inglés residual

La comparación reproducible con el compilador de TypeScript identifica 183 nombres iniciales retirados. La conversión de la matriz aprobada es **183/183 (100 %)**. No se incluyen en el denominador contratos, nombres de framework ni APIs externas.

## Excepciones justificadas

- **Next.js y React:** `page`, `layout`, `route`, `middleware`, `GET`, `POST`, `PATCH`, `DELETE`, `runtime`, `metadata`, `config`, `params`, `useState`, `useEffect`, `useCallback`, `useMemo`, `NextRequest` y `NextResponse`.
- **NextAuth:** propiedades `authorize`, `jwt`, `session` y campos de sesión/JWT exigidos por la biblioteca.
- **Prisma/MySQL:** modelos `User`, `Workspace`, `SecurityPolicy`, `DocumentPasswordGrant`, `AuditLog`, `Config`, `NomenclatureField`; propiedades `where`, `select`, `include`, `orderBy`, `data`; tablas y columnas físicas. Traducirlos sin `@map`/`@@map` produciría riesgo de DDL.
- **Contratos HTTP:** rutas `/api/**`, claves como `userId`, `workspaceId`, `fileName`, `workspaces`, `policies`, `logs`, `success` y valores persistidos como `ADMIN`, `WEB_VIEWER`, `SUCCESS` o `SEMANTIC`.
- **Google/OAuth:** `access_token`, `refresh_token`, `client_id`, `mimeType`, `parents`, `pageToken`, `webViewLink` y `appProperties` son campos externos.
- **Node/Web/Ghostscript/pdfjs:** nombres de módulos, APIs y argumentos oficiales permanecen intactos.
- **Archivos de componentes:** los archivos históricos `AppIcon.tsx`, `Providers.tsx` y `DriveFolderBrowser.tsx` conservan su ruta para evitar churn de imports y referencias; sus símbolos exportados están en español.
- **`middleware.ts`:** Next.js 16 lo marca como deprecado en favor de `proxy.ts`; se documenta como cambio de plataforma separado porque intercepta autorización.

No quedan pendientes genéricos dentro de la matriz aprobada.

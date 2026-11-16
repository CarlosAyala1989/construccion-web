# Arquitectura

La aplicación usa App Router. `src/app` contiene páginas y Route Handlers; `src/components` contiene interfaz reutilizable; `src/lib` concentra autenticación, autorización documental, almacenamiento, Drive, PDF y reglas de usuario; Prisma representa MySQL.

Los flujos principales son:

1. NextAuth valida credenciales, reCAPTCHA y TOTP.
2. El panel administra usuarios, espacios, políticas, configuración y bitácoras.
3. El módulo documental autoriza el espacio, elige una credencial, procesa el PDF y usa almacenamiento local o Drive.
4. `/api/sync/*` mantiene el contrato con la aplicación de escritorio.

Los archivos especiales `page.tsx`, `layout.tsx`, `route.ts`, los métodos HTTP y los límites cliente/servidor permanecen conforme a Next 16.

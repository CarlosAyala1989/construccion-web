# DocuZen Web

Aplicación web de gestión documental construida con Next.js 16, React 19, TypeScript, Prisma 5 y MySQL. Administra usuarios, espacios de trabajo, políticas de seguridad, bitácoras y documentos almacenados localmente o en Google Drive.

## Requisitos

- Node.js 24, de acuerdo con los flujos de integración continua.
- MySQL accesible mediante `DATABASE_URL`.
- Ghostscript para cifrar, comprimir y preparar archivos PDF.
- Variables de NextAuth, reCAPTCHA, Google Drive y TOTP descritas en `SEGURIDAD_LOGIN.md`.
- `SYNC_API_TOKEN`: secreto opaco, largo y exclusivo del servidor para autenticar `/api/sync/*`. Configúrelo como Secret en cada entorno y compártalo solo con el cliente de escritorio autorizado.

## Preparación

```bash
npm ci
npx prisma generate
npm run dev
```

La aplicación se publica localmente en `http://localhost:3000`.

## Verificación

```bash
npm test
npm run lint
npx tsc --noEmit
npx prisma validate
npm run build
```

Las rutas de App Router (`page.tsx`, `layout.tsx`, `route.ts`), los métodos HTTP exportados y los contratos externos no se traducen. Los nombres físicos de MySQL y las claves JSON consumidas por el cliente de escritorio permanecen estables.

## Refactorización al español

La evidencia, el diccionario, las dependencias y las excepciones se mantienen en `docs/refactorizacion-espanol/`. La rama de trabajo es `refactor/espanol-latam-web-v01`; no se realizan migraciones lingüísticas de base de datos ni cambios de contratos públicos.

## Proyecto académico

Curso Construcción de Software II, Universidad Privada de Tacna, 2026. Integrantes: Carlos Daniel Ayala Ramos y Ahmed Hasan Akhtar Oviedo.

# Inventario de símbolos

La auditoría inicial registró 533 nombres únicos de declaraciones TypeScript/TSX. La comparación mediante el compilador de TypeScript entre `8a0d2a8659c572ba2b4db78d84c9d2707d1744f4` y la rama actual identifica 183 nombres propios en inglés retirados y 196 nombres nuevos, principalmente equivalentes en español y DTO tipados añadidos.

| Grupo | Ejemplos iniciales | Clasificación | Tratamiento |
|---|---|---|---|
| Utilidades | `formatDate`, `safeJsonParse`, `buildQueryParams` | TRADUCIBLE_LOCAL | `formatearFecha`, `analizarJsonSeguro`, `construirParametrosConsulta` |
| Acceso documental | `getAccessibleWorkspaces`, `getUploadCredentialForUser` | TRADUCIBLE_MULTIMODULO | `obtenerEspaciosTrabajoAccesibles`, `obtenerCredencialCargaUsuario` |
| Almacenamiento | `listLocalPdfs`, `preventLocalCollision` | TRADUCIBLE_MULTIMODULO | `listarPdfLocales`, `evitarColisionLocal` |
| Google Drive interno | `getDriveAccessToken`, `uploadDrivePdf`, `GoogleDriveError` | TRADUCIBLE_MULTIMODULO | `obtenerTokenAccesoDrive`, `subirPdfDrive`, `ErrorGoogleDrive` |
| PDF | `encryptPdfForStorage`, `tryRenderPdfToImages` | TRADUCIBLE_MULTIMODULO | `cifrarPdfParaAlmacenamiento`, `intentarRenderizarPdfAImagenes` |
| Autenticación | `authOptions`, `verifyTotpCode`, `verifyRecaptchaToken` | TRADUCIBLE_MULTIMODULO | `opcionesAutenticacion`, `verificarCodigoTotp`, `verificarTokenRecaptcha` |
| Componentes | `AppIcon`, `Providers`, `DriveFolderBrowser` | TRADUCIBLE_MULTIMODULO | `IconoAplicacion`, `ProveedoresSesion`, `ExploradorCarpetasDrive` |
| Páginas y DTO locales | `LoginPage`, `Workspace`, `PasswordOption` | TRADUCIBLE_LOCAL/CON_ADAPTADOR | componentes y tipos locales traducidos; campos externos conservados |
| Pruebas | auxiliares y tipos de escenario | TRADUCIBLE_LOCAL | nombres descriptivos en español |
| App Router | `page.tsx`, `layout.tsx`, `route.ts`, `GET`, `POST`, `params` | OBLIGATORIO_FRAMEWORK | sin cambio |
| Prisma/API | modelos, campos, claves JSON, rutas y valores | CONTRATO_CONGELADO | sin cambio físico ni serializado |
| Terceros | React, NextAuth, Google, Node, Ghostscript | EXTERNO | sin cambio |

Las excepciones se detallan en `09-ingles-residual.md`.

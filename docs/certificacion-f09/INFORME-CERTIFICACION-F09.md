# Certificación F09 — aplicación web

Fecha: 2026-11-17 (America/Lima).

## Resultado

**BLOQUEADO para producción.**

La regresión local es satisfactoria, pero permanece un hallazgo alto: `User.twoFactorSecret`, `Workspace.defaultPassword`, `Workspace.cloudRefreshToken`, `SecurityPolicy.password` y `Config.cloudCredentials` se almacenan en texto claro en MySQL. La corrección requiere un diseño coordinado con el escritorio, custodia externa de claves, lectura dual, migración idempotente, rotación y rollback verificados. No se improvisó una migración destructiva ni se usaron secretos reales.

## Evidencia ejecutada

| Comando o revisión | Resultado |
|---|---|
| `npm test` | 15/15 aprobadas |
| `npm run lint` | Aprobado |
| `npm run build` | Aprobado; 31 páginas generadas |
| Escaneo Codex Security sobre `7aed6a0eb6348ba136547b8040994064d1a23333` | 1 hallazgo alto confirmado |
| Historial Git por firmas conocidas | Sin credenciales reales confirmadas; no sustituye gitleaks/trufflehog |

Escaneo: `72e86b13-7400-4506-8f3c-21c542476faa`.

## Google Drive

No había credenciales OAuth, cuenta ni carpeta aislada de prueba. Por tanto no se certificaron consentimiento, refresh token, renovación, permisos, Shared Drives, upload/download real ni recuperación ante una carga interrumpida. El código crea una sesión resumible, pero realiza un único `PUT` y no conserva URL/offset para reanudar después de un reinicio.

Acciones manuales obligatorias:

1. Crear un proyecto Google Cloud y una cuenta sin datos reales.
2. Habilitar Drive API y registrar orígenes/redirects exactos.
3. Provisionar `NEXT_PUBLIC_GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` fuera de Git.
4. Validar refresh, navegación, permisos, subida pequeña y mayor de 5 MB, colisiones, descarga y SHA-256.
5. Revocar consentimiento y permisos para verificar errores 401/403 e `invalid_grant`.
6. Interrumpir una carga grande y demostrar reanudación real; hoy se espera fallo.

## Condiciones para levantar el bloqueo

- Cifrado autenticado versionado para secretos MySQL, con clave externa y rotación.
- APIs y UI sin devolución o visualización innecesaria de secretos.
- Token de sincronización con alcance y rotación por cliente.
- Google Drive real aprobado con datos sintéticos.
- Recuperación de cargas interrumpidas demostrada.
- Escaneo de secretos en CI y rollback probado sobre snapshot MySQL.

# Compatibilidad

Se conservaron los nombres físicos `User`, `Workspace`, `SecurityPolicy`, `DocumentPasswordGrant`, `AuditLog`, `Config` y `NomenclatureField`, así como todas sus columnas. No se generó ni aplicó migración.

Permanecen estables las rutas `/api/*`, los contratos de sincronización, los prefijos `DEFAULT:`, `POLICY:`, `LOCAL:` y los valores de roles, estados y tipos. La compilación final enumeró las mismas 31 rutas de aplicación.

La compatibilidad real con escritorio, MySQL, Drive, reCAPTCHA, TOTP y Ghostscript requiere servicios de prueba controlados; no se declaró validación dinámica de esos sistemas.

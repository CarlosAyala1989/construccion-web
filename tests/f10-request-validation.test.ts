import assert from "node:assert/strict";
import { test } from "node:test";
import { construirCsv, codificarCeldaCsv } from "../src/lib/csv";
import {
  interpretarActualizacionConfiguracion,
  interpretarActualizacionUsuario,
  interpretarNuevaNomenclatura,
  interpretarNuevaPolitica,
  interpretarPaginacionBitacora,
} from "../src/lib/request-validation";

test("F10 acepta una configuraci\u00f3n parcial v\u00e1lida y conserva tipos estrictos", () => {
  assert.deepEqual(interpretarActualizacionConfiguracion({
    compressionEnabled: true,
    compressionThresholdMb: 25,
    deleteLocalAfterUpload: false,
    cloudProvider: "GOOGLE_DRIVE",
    cloudCredentials: null,
  }), {
    ok: true,
    value: {
      compressionEnabled: true,
      compressionThresholdMb: 25,
      deleteLocalAfterUpload: false,
      cloudProvider: "GOOGLE_DRIVE",
      cloudCredentials: null,
    },
  });
});

test("F10 rechaza configuraci\u00f3n vac\u00eda, campos extra, booleanos falsos y umbrales fuera de rango", () => {
  assert.equal(interpretarActualizacionConfiguracion({}).ok, false);
  assert.equal(interpretarActualizacionConfiguracion({ compressionEnabled: "true" }).ok, false);
  assert.equal(interpretarActualizacionConfiguracion({ compressionThresholdMb: 0 }).ok, false);
  assert.equal(interpretarActualizacionConfiguracion({ compressionThresholdMb: 1.5 }).ok, false);
  assert.equal(interpretarActualizacionConfiguracion({ cloudProvider: "OTRO" }).ok, false);
  assert.equal(interpretarActualizacionConfiguracion({ compressionEnabled: true, extra: true }).ok, false);
});

test("F10 normaliza una pol\u00edtica v\u00e1lida y aplica valores predeterminados seguros", () => {
  assert.deepEqual(interpretarNuevaPolitica({ type: "SEMANTIC", target: "  Confidencial  ", password: "secreto" }), {
    ok: true,
    value: { type: "SEMANTIC", target: "Confidencial", password: "secreto", priority: 0, workspaceId: null },
  });
});

test("F10 rechaza pol\u00edticas incompletas, enumeraciones, contrase\u00f1as y prioridades inv\u00e1lidas", () => {
  assert.equal(interpretarNuevaPolitica({ type: "OTHER", target: "X", password: "secreto" }).ok, false);
  assert.equal(interpretarNuevaPolitica({ type: "VISUAL", target: " ", password: "secreto" }).ok, false);
  assert.equal(interpretarNuevaPolitica({ type: "VISUAL", target: "Sello\ninyectado", password: "secreto" }).ok, false);
  assert.equal(interpretarNuevaPolitica({ type: "VISUAL", target: "Sello", password: "12345" }).ok, false);
  assert.equal(interpretarNuevaPolitica({ type: "VISUAL", target: "Sello", password: "secreto", priority: 2.5 }).ok, false);
  assert.equal(interpretarNuevaPolitica({ type: "VISUAL", target: "Sello", password: "secreto", unknown: 1 }).ok, false);
});

test("F10 acepta nomenclaturas v\u00e1lidas y rechaza orden, separador y tipos inseguros", () => {
  assert.deepEqual(interpretarNuevaNomenclatura({ fieldName: "  Proyecto ", fieldOrder: 2, isRequired: false, separator: "_-" }), {
    ok: true,
    value: { fieldName: "Proyecto", fieldOrder: 2, isRequired: false, separator: "_-" },
  });
  assert.equal(interpretarNuevaNomenclatura({ fieldName: "Proyecto", fieldOrder: -1 }).ok, false);
  assert.equal(interpretarNuevaNomenclatura({ fieldName: "Proyecto", isRequired: "false" }).ok, false);
  assert.equal(interpretarNuevaNomenclatura({ fieldName: "Proyecto", separator: "/" }).ok, false);
  assert.equal(interpretarNuevaNomenclatura({ fieldName: "Proyecto\nmalicioso" }).ok, false);
  assert.equal(interpretarNuevaNomenclatura({ fieldName: "Proyecto", separator: "____" }).ok, false);
});

test("F10 acepta una actualizaci\u00f3n de usuario v\u00e1lida y normaliza listas", () => {
  assert.deepEqual(interpretarActualizacionUsuario({
    name: "  Ana Operadora ",
    email: "ana@example.test",
    role: "EMPLOYEE",
    accessRole: "WEB_VIEWER",
    documentAccessMode: "PASSWORD_SCOPED",
    workspaceIds: [" ws-1 "],
    passwordGrantKeys: ["DEFAULT:ws-1"],
  }), {
    ok: true,
    value: {
      name: "Ana Operadora",
      email: "ana@example.test",
      role: "EMPLOYEE",
      accessRole: "WEB_VIEWER",
      documentAccessMode: "PASSWORD_SCOPED",
      workspaceIds: ["ws-1"],
      passwordGrantKeys: ["DEFAULT:ws-1"],
    },
  });
});

test("F10 rechaza actualizaciones de usuario vac\u00edas, campos extra, enumeraciones y listas inv\u00e1lidas", () => {
  assert.equal(interpretarActualizacionUsuario({}).ok, false);
  assert.equal(interpretarActualizacionUsuario({ email: "sin-arroba" }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ role: "SUPERADMIN" }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ accessRole: "DESCONOCIDO" }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ documentAccessMode: "PUBLIC" }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ workspaceIds: ["ws-1", "ws-1"] }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ workspaceIds: ["../ws-1"] }).ok, false);
  assert.equal(interpretarActualizacionUsuario({ name: "Ana", isActive: true }).ok, false);
});

test("F10 neutraliza f\u00f3rmulas y escapa todas las celdas del CSV", () => {
  assert.equal(codificarCeldaCsv("=HYPERLINK(\"https://example.test\")"), "\"'=HYPERLINK(\"\"https://example.test\"\")\"");
  assert.equal(codificarCeldaCsv("  +SUM(1,2)"), "\"'  +SUM(1,2)\"");
  assert.equal(codificarCeldaCsv("texto, con coma"), "\"texto, con coma\"");
  assert.equal(construirCsv([["ID", "Detalle"], ["-1+2", "normal"]]), "\"ID\",\"Detalle\"\n\"'-1+2\",\"normal\"");
});

test("F10 aplica valores predeterminados y acepta l\u00edmites v\u00e1lidos de bit\u00e1cora", () => {
  assert.deepEqual(interpretarPaginacionBitacora(null, null), { ok: true, value: { page: 1, limit: 50 } });
  assert.deepEqual(interpretarPaginacionBitacora("2", "100"), { ok: true, value: { page: 2, limit: 100 } });
});

test("F10 rechaza p\u00e1ginas y l\u00edmites negativos, no num\u00e9ricos, parciales o excesivos", () => {
  for (const [page, limit] of [
    ["0", "50"],
    ["-1", "50"],
    ["NaN", "50"],
    ["2abc", "50"],
    ["1", "0"],
    ["1", "-5"],
    ["1", "101"],
    ["1", "1.5"],
  ] as const) {
    assert.equal(interpretarPaginacionBitacora(page, limit).ok, false);
  }
});

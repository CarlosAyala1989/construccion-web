import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  interpretarActualizacionConfiguracion,
  interpretarRutaDestinoDisponible,
} from "../src/lib/request-validation";

test("F11 rechaza Dropbox como proveedor de nuevas configuraciones con un error explícito", () => {
  assert.deepEqual(interpretarActualizacionConfiguracion({ cloudProvider: "DROPBOX" }), {
    ok: false,
    error: "Dropbox no está disponible en esta versión.",
  });
  assert.equal(interpretarActualizacionConfiguracion({ cloudProvider: "MANUAL" }).ok, true);
  assert.equal(interpretarActualizacionConfiguracion({ cloudProvider: "GOOGLE_DRIVE" }).ok, true);
});

test("F11 rechaza rutas Dropbox nuevas sin bloquear los destinos soportados", () => {
  for (const cloudPath of ["Dropbox: /Empresa", "  dropbox:/Documentos", "DROPBOX"]) {
    assert.deepEqual(interpretarRutaDestinoDisponible(cloudPath), {
      ok: false,
      error: "Dropbox no está disponible para nuevos espacios de trabajo en esta versión.",
    });
  }

  assert.deepEqual(interpretarRutaDestinoDisponible("  LOCAL: D:/Documentos  "), {
    ok: true,
    value: "LOCAL: D:/Documentos",
  });
  assert.equal(interpretarRutaDestinoDisponible("Google Drive: Empresa").ok, true);
});

test("F11 muestra Dropbox solo como legado o no disponible y elimina acciones de alta", () => {
  const configSource = readFileSync(join(process.cwd(), "src/app/dashboard/config/page.tsx"), "utf8");
  const workspacesSource = readFileSync(join(process.cwd(), "src/app/dashboard/workspaces/page.tsx"), "utf8");

  assert.doesNotMatch(configSource, /<option value="DROPBOX">Dropbox<\/option>/);
  assert.match(configSource, /Dropbox \(legado, no disponible\)/);
  assert.doesNotMatch(workspacesSource, /setPickerTab\("dropbox"\)|confirmDropboxSelection|setDropboxPath/);
  assert.match(workspacesSource, /Dropbox \(no disponible\)/);
  assert.match(workspacesSource, /Dropbox heredado · no disponible/);
});

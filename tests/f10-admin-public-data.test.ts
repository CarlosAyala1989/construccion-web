import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sanitizarConfiguracionAdministrativa,
  sanitizarEspacioAdministrativo,
  sanitizarPoliticaAdministrativa,
  sanitizarUsuarioAdministrativo,
} from "../src/lib/admin-public-data";

test("F10 reemplaza credenciales globales por un indicador", () => {
  const safe = sanitizarConfiguracionAdministrativa({ id: "cfg-1", cloudCredentials: "{secreto}" });
  assert.deepEqual(safe, { id: "cfg-1", cloudCredentialsConfigured: true });
  assert.equal("cloudCredentials" in safe, false);
});

test("F10 elimina secretos de espacios y conserva indicadores de configuraci\u00f3n", () => {
  const safe = sanitizarEspacioAdministrativo({
    id: "ws-1",
    name: "Legal",
    defaultPassword: "secreto",
    cloudRefreshToken: "refresh-token",
  });
  assert.deepEqual(safe, {
    id: "ws-1",
    name: "Legal",
    defaultPasswordConfigured: true,
    cloudRefreshTokenConfigured: true,
  });
  assert.equal("defaultPassword" in safe, false);
  assert.equal("cloudRefreshToken" in safe, false);
});

test("F10 elimina contrase\u00f1as de pol\u00edticas", () => {
  const safe = sanitizarPoliticaAdministrativa({ id: "policy-1", password: "secreto" });
  assert.deepEqual(safe, { id: "policy-1", passwordConfigured: true });
  assert.equal("password" in safe, false);
});

test("F10 elimina secretos de usuario y espacios anidados", () => {
  const safe = sanitizarUsuarioAdministrativo({
    id: "user-1",
    password: "hash",
    twoFactorSecret: "totp",
    workspaces: [{ id: "ws-1", defaultPassword: "secreto", cloudRefreshToken: null }],
  });
  assert.equal("password" in safe, false);
  assert.equal("twoFactorSecret" in safe, false);
  assert.deepEqual(safe.workspaces, [{
    id: "ws-1",
    defaultPasswordConfigured: true,
    cloudRefreshTokenConfigured: false,
  }]);
});

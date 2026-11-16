import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { autenticarSincronizacion } from "../src/lib/sync-auth";

const originalToken = process.env.SYNC_API_TOKEN;

afterEach(() => {
  if (originalToken === undefined) delete process.env.SYNC_API_TOKEN;
  else process.env.SYNC_API_TOKEN = originalToken;
});

function requestWithAuthorization(value?: string) {
  return new Request("http://localhost/api/sync/config", {
    headers: value ? { authorization: value } : undefined,
  });
}

test("falla de forma segura cuando el secreto no está configurado", () => {
  delete process.env.SYNC_API_TOKEN;
  assert.equal(
    autenticarSincronizacion(requestWithAuthorization("Bearer cualquiera"))?.status,
    503,
  );
});

test("rechaza encabezados ausentes, mal formados y tokens incorrectos", () => {
  process.env.SYNC_API_TOKEN = "secreto-de-prueba-robusto";
  assert.equal(autenticarSincronizacion(requestWithAuthorization())?.status, 401);
  assert.equal(autenticarSincronizacion(requestWithAuthorization("Basic abc"))?.status, 401);
  assert.equal(autenticarSincronizacion(requestWithAuthorization("Bearer cualquiera"))?.status, 401);
  assert.equal(
    autenticarSincronizacion(
      requestWithAuthorization("Bearer secreto-de-prueba-robusto extra"),
    )?.status,
    401,
  );
});

test("acepta exclusivamente el token de sincronización configurado", () => {
  process.env.SYNC_API_TOKEN = "secreto-de-prueba-robusto";
  assert.equal(
    autenticarSincronizacion(
      requestWithAuthorization("Bearer secreto-de-prueba-robusto"),
    ),
    null,
  );
});

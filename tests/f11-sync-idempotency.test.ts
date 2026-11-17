import assert from "node:assert/strict";
import { test } from "node:test";
import {
  construirIdAuditoriaSincronizacion,
  interpretarIdOperacion,
} from "../src/lib/sync-idempotency";

test("F11 acepta identificadores estables seguros", () => {
  assert.deepEqual(interpretarIdOperacion("queue:abc-123"), {
    ok: true,
    value: "queue:abc-123",
  });
  assert.equal(
    construirIdAuditoriaSincronizacion("upload", "queue:abc-123"),
    "sync-upload:queue:abc-123",
  );
});

test("F11 rechaza identificadores ausentes o no acotados", () => {
  for (const value of [undefined, "", "con espacios", "../escape", "a".repeat(129)]) {
    assert.equal(interpretarIdOperacion(value).ok, false);
  }
});

test("F11 separa namespaces de logs y cargas", () => {
  assert.notEqual(
    construirIdAuditoriaSincronizacion("log", "same"),
    construirIdAuditoriaSincronizacion("upload", "same"),
  );
});


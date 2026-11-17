import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  construirAadSecreto,
  cifrarSecretoMysql,
  descifrarSecretoMysql,
  esSecretoCifrado,
  requiereRecifradoSecreto,
} from "../src/lib/mysql-secrets";

const key = Buffer.alloc(32, 0x2a).toString("base64");
process.env.DOCUZEN_SECRET_KEYS = JSON.stringify({ qa2026: key, anterior: Buffer.alloc(32, 0x19).toString("base64") });
process.env.DOCUZEN_SECRET_ACTIVE_KEY_ID = "qa2026";

test("F11 cifra con AES-GCM, AAD contextual y conserva lectura heredada", () => {
  const aad = construirAadSecreto("User", "twoFactorSecret", "user-1");
  const envelope = cifrarSecretoMysql("SECRETO-TOTP", aad);
  assert.equal(esSecretoCifrado(envelope), true);
  assert.equal(descifrarSecretoMysql(envelope, aad), "SECRETO-TOTP");
  assert.equal(descifrarSecretoMysql("texto-heredado", aad), "texto-heredado");
  assert.equal(requiereRecifradoSecreto(envelope), false);
  assert.throws(() => descifrarSecretoMysql(envelope, construirAadSecreto("User", "twoFactorSecret", "user-2")));
});

test("F11 el escritorio descifra exactamente el envelope emitido por Node", () => {
  const aad = construirAadSecreto("Workspace", "cloudRefreshToken", "workspace-1");
  const envelope = cifrarSecretoMysql("refresh-token-interoperable", aad);
  const script = [
    "from src.database.mysql_secrets import descifrar_secreto_mysql",
    "import sys",
    "print(descifrar_secreto_mysql(sys.argv[1], sys.argv[2]))",
  ].join(";");
  const result = spawnSync("python", ["-c", script, envelope, aad], {
    cwd: process.cwd().replace("construccion-web", "construccion-escritorio"),
    env: process.env,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "refresh-token-interoperable");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCreateUserPayload } from "../src/lib/user-creation";
import { createUserBody } from "./rf-web.fixtures";

test("unitaria valida datos y normaliza espacios sin aceptar roles de acceso inventados", () => {
  for (const input of [null, [], createUserBody({ email: "invalido" }),
    createUserBody({ password: "123" }), createUserBody({ accessRole: "ADMIN" }),
    createUserBody({ workspaceIds: [null] })]) {
    assert.equal(parseCreateUserPayload(input).ok, false);
  }
  const result = parseCreateUserPayload(createUserBody({ name: " Ana ", workspaceIds: [" espacio-1 ", "espacio-1"] }));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.name, "Ana");
  assert.deepEqual(result.value.workspaceIds, ["espacio-1"]);
  assert.equal(result.value.accessRole, "DESKTOP_SCANNER");
});

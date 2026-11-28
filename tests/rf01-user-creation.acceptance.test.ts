import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../src/app/api/users/route";
import { createUserBody, jsonRequest, webFixture } from "./rf-web.fixtures";

test("aceptacion solo ADMIN crea usuarios y no puede elevar el rol del perfil creado", async context => {
  const fixture = await webFixture(context);
  const administrator = fixture.session;
  fixture.session = null;
  assert.equal((await POST(jsonRequest(createUserBody()))).status, 403);
  fixture.session = { ...administrator!, user: { ...administrator!.user, role: "EMPLOYEE" } };
  assert.equal((await POST(jsonRequest(createUserBody()))).status, 403);
  assert.equal(fixture.users.length, 0);
  assert.equal(fixture.audits.length, 0);
  fixture.session = administrator;
  const response = await POST(jsonRequest(createUserBody({
    role: "ADMIN", accessRole: "WEB_VIEWER", documentAccessMode: "PASSWORD_SCOPED",
    passwordGrantKeys: ["DEFAULT:espacio-1"],
  })));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).role, "EMPLOYEE");
  assert.equal(fixture.grants.length, 1);
  assert.equal(fixture.grants[0].credentialKey, "DEFAULT:espacio-1");
});

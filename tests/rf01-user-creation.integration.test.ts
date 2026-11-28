import assert from "node:assert/strict";
import { test } from "node:test";
import bcrypt from "bcrypt";
import { POST } from "../src/app/api/users/route";
import { createUserBody, jsonRequest, TEST_PASSWORD, webFixture } from "./rf-web.fixtures";

test("integracion crea perfil con hash, espacio y auditoria sin devolver secretos", async context => {
  const fixture = await webFixture(context);
  const response = await POST(jsonRequest(createUserBody()));
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(fixture.users.length, 1);
  assert.equal(await bcrypt.compare(TEST_PASSWORD, fixture.users[0].password), true);
  assert.notEqual(fixture.users[0].password, TEST_PASSWORD);
  assert.deepEqual(fixture.users[0].workspaces, [{ id: "espacio-1" }]);
  assert.equal(fixture.audits[0].action, "USER_CREATED");
  assert.equal(fixture.audits[0].userId, fixture.session?.user.id);
  assert.equal(body.role, "EMPLOYEE");
  assert.equal("password" in body, false);
  assert.equal("twoFactorSecret" in body, false);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../src/app/api/users/route";
import { createUserBody, jsonRequest, webFixture } from "./rf-web.fixtures";

test("funcional rechaza duplicados, JSON invalido y espacios inexistentes sin crear cuentas", async context => {
  const fixture = await webFixture(context);
  assert.equal((await POST(jsonRequest(createUserBody({ email: fixture.user.email })))).status, 409);
  fixture.workspaceCount = 0;
  assert.equal((await POST(jsonRequest(createUserBody()))).status, 400);
  const invalidJson = new Request("http://localhost/api/users", { method: "POST", body: "{" });
  assert.equal((await POST(invalidJson)).status, 400);
  assert.equal(fixture.users.length, 0);
  assert.equal(fixture.audits.length, 0);
});

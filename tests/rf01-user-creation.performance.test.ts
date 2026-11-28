import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../src/app/api/users/route";
import { createUserBody, jsonRequest, webFixture } from "./rf-web.fixtures";

test("rendimiento crea diez perfiles con bcrypt real y persistencia simulada", async context => {
  const fixture = await webFixture(context);
  const started = performance.now();
  for (let index = 0; index < 10; index += 1) {
    const response = await POST(jsonRequest(createUserBody({ email: `nuevo-${index}@example.test` })));
    assert.equal(response.status, 201);
  }
  assert.equal(fixture.users.length, 10);
  assert.equal(new Set(fixture.users.map(user => user.id)).size, 10);
  assert.equal(fixture.audits.length, 10);
  assert.ok(performance.now() - started < 15000);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { readdir } from "node:fs/promises";
import { POST } from "../src/app/api/documents/upload/route";
import { uploadRequest, webFixture } from "./rf-web.fixtures";

test("aceptacion rechaza carga anonima, visor, PDF invalido y espacio sin clave sin almacenar", async context => {
  const fixture = await webFixture(context);
  const session = fixture.session;
  fixture.session = null;
  assert.equal((await POST(uploadRequest())).status, 401);
  fixture.session = session;
  assert.equal((await POST(uploadRequest())).status, 403);
  fixture.user.role = "ADMIN";
  fixture.user.isActive = false;
  assert.equal((await POST(uploadRequest())).status, 403);
  fixture.user.isActive = true;
  assert.equal((await POST(uploadRequest(Buffer.from("no es PDF")))).status, 400);
  fixture.authorizedWorkspace = false;
  assert.equal((await POST(uploadRequest())).status, 403);
  fixture.authorizedWorkspace = true;
  fixture.workspace.defaultPassword = "";
  assert.equal((await POST(uploadRequest())).status, 403);
  assert.deepEqual(await readdir(fixture.directory), []);
  assert.equal(fixture.audits.length, 0);
});

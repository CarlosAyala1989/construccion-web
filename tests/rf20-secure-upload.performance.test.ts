import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../src/app/api/documents/upload/route";
import { listLocalPdfs, readLocalPdf } from "../src/lib/document-storage";
import { uploadRequest, webFixture } from "./rf-web.fixtures";

test("rendimiento carga cinco versiones cifradas conservando cada PDF", async context => {
  const fixture = await webFixture(context);
  fixture.user.role = "ADMIN";
  const started = performance.now();
  for (let index = 0; index < 5; index += 1) {
    assert.equal((await POST(uploadRequest())).status, 201);
  }
  const files = await listLocalPdfs(fixture.workspace);
  assert.equal(files.length, 5);
  assert.equal(new Set(files.map(file => file.id)).size, 5);
  for (const file of files) {
    assert.match((await readLocalPdf(fixture.workspace, file.id)).buffer.toString("latin1"), /\/Encrypt\b/);
  }
  assert.equal(fixture.audits.length, 5);
  assert.ok(performance.now() - started < 30000);
});

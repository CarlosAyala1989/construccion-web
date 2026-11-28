import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../src/app/api/documents/upload/route";
import { readLocalPdf } from "../src/lib/document-storage";
import { uploadRequest, webFixture, TEST_PASSWORD } from "./rf-web.fixtures";

test("funcional ADMIN carga PDF cifrado al repositorio y audita sin exponer clave", async context => {
  const fixture = await webFixture(context);
  fixture.user.role = "ADMIN";
  const response = await POST(uploadRequest());
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.file.provider, "LOCAL");
  const persisted = await readLocalPdf(fixture.workspace, body.file.id);
  assert.match(persisted.buffer.toString("latin1"), /\/Encrypt\b/);
  assert.equal(fixture.audits[0].action, "DOCUMENT_UPLOADED_WEB");
  assert.equal(JSON.stringify(body).includes(TEST_PASSWORD), false);
  assert.equal(JSON.stringify(fixture.audits).includes(TEST_PASSWORD), false);
});

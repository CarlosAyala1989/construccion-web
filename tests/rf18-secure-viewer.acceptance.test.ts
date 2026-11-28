import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../src/app/api/documents/view/route";
import { writeLocalPdf } from "../src/lib/document-storage";
import { encryptPdfForStorage } from "../src/lib/pdf-server";
import { pdfFixture, TEST_PASSWORD, viewRequest, webFixture } from "./rf-web.fixtures";

test("aceptacion impide ver PDF sin sesion, cuenta activa, espacio o permiso documental", async context => {
  const fixture = await webFixture(context);
  const stored = await writeLocalPdf(fixture.workspace, "acta.pdf", await encryptPdfForStorage(pdfFixture(), TEST_PASSWORD));
  const session = fixture.session;
  fixture.session = null;
  assert.equal((await GET(viewRequest(stored.id))).status, 401);
  fixture.session = session;
  fixture.user.isActive = false;
  assert.equal((await GET(viewRequest(stored.id))).status, 403);
  fixture.user.isActive = true;
  fixture.user.accessRole = "DESKTOP_SCANNER";
  assert.equal((await GET(viewRequest(stored.id))).status, 403);
  fixture.user.accessRole = "WEB_VIEWER";
  fixture.authorizedWorkspace = false;
  assert.equal((await GET(viewRequest(stored.id))).status, 403);
  fixture.authorizedWorkspace = true;
  fixture.user.documentAccessMode = "PASSWORD_SCOPED";
  assert.equal((await GET(viewRequest(stored.id))).status, 403);
  assert.equal(fixture.audits.length, 0);
  fixture.grants.push({ sourceType: "DEFAULT", workspace: fixture.workspace, securityPolicy: null });
  const grantedResponse = await GET(viewRequest(stored.id));
  assert.equal(grantedResponse.status, 200);
  assert.equal((await grantedResponse.text()).includes(TEST_PASSWORD), false);
  fixture.grants.length = 0;
  assert.equal((await GET(viewRequest(stored.id))).status, 403);
  assert.equal(fixture.audits.length, 1);
});

test("aceptacion administrador autorizado puede visualizar sin recibir la clave", async context => {
  const fixture = await webFixture(context);
  fixture.user.role = "ADMIN";
  const stored = await writeLocalPdf(fixture.workspace, "acta.pdf", await encryptPdfForStorage(pdfFixture(), TEST_PASSWORD));
  const response = await GET(viewRequest(stored.id));
  assert.equal(response.status, 200);
  assert.equal((await response.text()).includes(TEST_PASSWORD), false);
});

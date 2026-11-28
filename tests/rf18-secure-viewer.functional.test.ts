import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../src/app/api/documents/view/route";
import { writeLocalPdf } from "../src/lib/document-storage";
import { encryptPdfForStorage } from "../src/lib/pdf-server";
import { pdfFixture, TEST_PASSWORD, viewRequest, webFixture } from "./rf-web.fixtures";

test("funcional entrega imagenes sin contrasena y registra visualizacion en servidor", async context => {
  const fixture = await webFixture(context);
  const encrypted = await encryptPdfForStorage(pdfFixture(), TEST_PASSWORD);
  const stored = await writeLocalPdf(fixture.workspace, "acta.pdf", encrypted);
  const response = await GET(viewRequest(stored.id));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  const body = await response.json();
  assert.equal(body.fileName, "acta.pdf");
  assert.equal(body.pages.length, 1);
  assert.match(body.pages[0].src, /^data:image\/png;base64,/);
  assert.equal(JSON.stringify(body).includes(TEST_PASSWORD), false);
  assert.equal(fixture.audits[0].action, "DOCUMENT_VIEWED");
  assert.equal(JSON.stringify(fixture.audits).includes(TEST_PASSWORD), false);
});

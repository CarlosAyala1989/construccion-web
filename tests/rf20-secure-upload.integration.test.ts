import assert from "node:assert/strict";
import { test } from "node:test";
import { encryptPdfForStorage, renderPdfImagesForViewing } from "../src/lib/pdf-server";
import { readLocalPdf, writeLocalPdf } from "../src/lib/document-storage";
import { pdfFixture, TEST_PASSWORD, webFixture } from "./rf-web.fixtures";

test("integracion cifra bytes antes de persistir y solo abre con clave autorizada", async context => {
  const fixture = await webFixture(context);
  const original = pdfFixture();
  const encrypted = await encryptPdfForStorage(original, TEST_PASSWORD);
  assert.notDeepEqual(encrypted, original);
  assert.match(encrypted.toString("latin1"), /\/Encrypt\b/);
  const stored = await writeLocalPdf(fixture.workspace, "acta.pdf", encrypted);
  const persisted = await readLocalPdf(fixture.workspace, stored.id);
  assert.deepEqual(persisted.buffer, encrypted);
  await assert.rejects(renderPdfImagesForViewing(persisted.buffer, []));
  const rendered = await renderPdfImagesForViewing(persisted.buffer, [{
    password: TEST_PASSWORD, sourceType: "DEFAULT", label: "Base", policyId: null, policyType: null, priority: -1,
  }]);
  assert.equal(rendered.pages.length, 1);
});

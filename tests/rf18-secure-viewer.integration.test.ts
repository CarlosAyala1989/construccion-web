import assert from "node:assert/strict";
import { test } from "node:test";
import { encryptPdfForStorage, renderPdfImagesForViewing, PdfProcessingError } from "../src/lib/pdf-server";
import { pdfFixture, TEST_PASSWORD } from "./rf-web.fixtures";

test("integracion renderiza PDF protegido a PNG con clave autorizada y rechaza otras claves", async () => {
  const encrypted = await encryptPdfForStorage(pdfFixture(2), TEST_PASSWORD);
  await assert.rejects(renderPdfImagesForViewing(encrypted, []),
    error => error instanceof PdfProcessingError && error.status === 403);
  const candidate = { password: TEST_PASSWORD, sourceType: "DEFAULT" as const,
    label: "Predeterminada", policyId: null, policyType: null, priority: -1 };
  const wrongCandidate = { ...candidate, password: "clave-no-autorizada" };
  await assert.rejects(renderPdfImagesForViewing(encrypted, [wrongCandidate]),
    error => error instanceof PdfProcessingError && error.status === 403);
  const result = await renderPdfImagesForViewing(encrypted, [wrongCandidate, candidate]);
  assert.equal(result.pages.length, 2);
  assert.deepEqual(result.pages.map(page => page.pageNumber), [1, 2]);
  for (const page of result.pages) {
    assert.equal(page.buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
});

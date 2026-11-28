import assert from "node:assert/strict";
import { test } from "node:test";
import { encryptPdfForStorage, renderPdfImagesForViewing } from "../src/lib/pdf-server";
import { pdfFixture, TEST_PASSWORD } from "./rf-web.fixtures";

test("rendimiento renderiza cinco paginas protegidas completas en menos de treinta segundos", async () => {
  const encrypted = await encryptPdfForStorage(pdfFixture(5), TEST_PASSWORD);
  const started = performance.now();
  const result = await renderPdfImagesForViewing(encrypted, [{
    password: TEST_PASSWORD, sourceType: "DEFAULT", label: "Base", policyId: null, policyType: null, priority: -1,
  }]);
  assert.deepEqual(result.pages.map(page => page.pageNumber), [1, 2, 3, 4, 5]);
  assert.ok(result.pages.every(page => page.buffer.length > 0));
  assert.ok(performance.now() - started < 30000);
});

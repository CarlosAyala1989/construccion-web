import assert from "node:assert/strict";
import { test } from "node:test";
import { canUseWebDocuments } from "../src/lib/document-access";
import { PdfProcessingError, getPdfProcessingErrorStatus } from "../src/lib/pdf-server";
import { userFixture } from "./rf-web.fixtures";

test("unitaria limita visor a WEB_VIEWER y ADMIN y conserva errores HTTP del renderizador", () => {
  assert.equal(canUseWebDocuments(userFixture()), true);
  assert.equal(canUseWebDocuments(userFixture({ accessRole: "DESKTOP_SCANNER" })), false);
  assert.equal(canUseWebDocuments(userFixture({ role: "ADMIN", accessRole: "DESKTOP_SCANNER" })), true);
  assert.equal(getPdfProcessingErrorStatus(new PdfProcessingError("denegado", 403, "denied")), 403);
  assert.equal(getPdfProcessingErrorStatus(new Error("fallo")), 500);
});

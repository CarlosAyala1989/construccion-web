import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizePdfFileName } from "../src/lib/document-storage";

test("unitaria limpia caracteres no validos y conserva la extension PDF", () => {
  assert.equal(sanitizePdfFileName("carpeta/acta:2026?.PDF"), "acta_2026_.PDF");
  assert.equal(sanitizePdfFileName("sin-extension"), "sin-extension.pdf");
});

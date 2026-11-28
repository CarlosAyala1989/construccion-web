import assert from "node:assert/strict";
import { test } from "node:test";
import { readLocalPdf, writeLocalPdf } from "../src/lib/document-storage";
import { createWorkspaceFixture } from "./rf14-local-file-collision.fixtures";

test("funcional agrega el sufijo v2 y mantiene ambos contenidos", async () => {
  const fixture = await createWorkspaceFixture();

  try {
    const first = await writeLocalPdf(fixture.workspace, "contrato.pdf", Buffer.from("original"));
    const second = await writeLocalPdf(fixture.workspace, "contrato.pdf", Buffer.from("duplicado"));
    const firstContent = await readLocalPdf(fixture.workspace, first.id);
    const secondContent = await readLocalPdf(fixture.workspace, second.id);

    assert.equal(first.name, "contrato.pdf");
    assert.equal(second.name, "contrato_v2.pdf");
    assert.equal(firstContent.buffer.toString("utf8"), "original");
    assert.equal(secondContent.buffer.toString("utf8"), "duplicado");
  } finally {
    await fixture.cleanup();
  }
});

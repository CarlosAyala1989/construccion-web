import assert from "node:assert/strict";
import { test } from "node:test";
import { readLocalPdf, writeLocalPdf } from "../src/lib/document-storage";
import { createWorkspaceFixture } from "./rf14-local-file-collision.fixtures";

test("aceptacion preserva las tres versiones con el mismo nombre", async () => {
  const fixture = await createWorkspaceFixture();

  try {
    const documents: Array<{ id: string; name: string }> = [];
    for (const version of ["version 1", "version 2", "version 3"]) {
      documents.push(
        await writeLocalPdf(fixture.workspace, "resolucion.pdf", Buffer.from(version)),
      );
    }
    const names = documents.map(document => document.name).sort();
    const contents = await Promise.all(
      documents.map(async document => {
        const stored = await readLocalPdf(fixture.workspace, document.id);
        return stored.buffer.toString("utf8");
      }),
    );

    assert.deepEqual(names, ["resolucion.pdf", "resolucion_v2.pdf", "resolucion_v3.pdf"]);
    assert.deepEqual(contents.sort(), ["version 1", "version 2", "version 3"]);
  } finally {
    await fixture.cleanup();
  }
});

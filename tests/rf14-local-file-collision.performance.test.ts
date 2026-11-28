import assert from "node:assert/strict";
import { test } from "node:test";
import { writeLocalPdf } from "../src/lib/document-storage";
import { createWorkspaceFixture } from "./rf14-local-file-collision.fixtures";

test("rendimiento almacena doscientas cincuenta archivos distintos", async () => {
  const fileCount = 250;
  const fixture = await createWorkspaceFixture();
  const startedAt = performance.now();

  try {
    const files = await Promise.all(
      Array.from({ length: fileCount }, (_, index) =>
        writeLocalPdf(
          fixture.workspace,
          `folio-${index}.pdf`,
          Buffer.from(`contenido-${index}`),
        ),
      ),
    );
    const elapsedMilliseconds = performance.now() - startedAt;

    assert.equal(new Set(files.map(file => file.name)).size, fileCount);
    assert.ok(elapsedMilliseconds < 10000);
  } finally {
    await fixture.cleanup();
  }
});

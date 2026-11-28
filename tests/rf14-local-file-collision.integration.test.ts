import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  listLocalFolder,
  readLocalPdf,
  writeLocalPdf,
} from "../src/lib/document-storage";
import { createWorkspaceFixture } from "./rf14-local-file-collision.fixtures";

test("integracion escribe, lee y lista un documento local", async () => {
  const fixture = await createWorkspaceFixture();

  try {
    const content = Buffer.from("contenido del PDF");
    const stored = await writeLocalPdf(fixture.workspace, "acta.pdf", content);
    const read = await readLocalPdf(fixture.workspace, stored.id);
    const listing = await listLocalFolder(fixture.workspace);

    assert.equal(read.name, "acta.pdf");
    assert.deepEqual(read.buffer, content);
    assert.deepEqual(listing.files.map(file => file.name), ["acta.pdf"]);
    assert.deepEqual(
      await readFile(path.join(fixture.basePath, fixture.workspace.name, stored.name)),
      content,
    );
  } finally {
    await fixture.cleanup();
  }
});

test("integracion rechaza una ruta codificada fuera del espacio local", async () => {
  const fixture = await createWorkspaceFixture();

  try {
    await mkdir(path.join(fixture.basePath, fixture.workspace.name), { recursive: true });
    await writeFile(path.join(fixture.basePath, "fuera.pdf"), "archivo fuera del espacio");
    const outsideFileId = Buffer.from("../fuera.pdf", "utf8").toString("base64url");

    await assert.rejects(readLocalPdf(fixture.workspace, outsideFileId));
  } finally {
    await fixture.cleanup();
  }
});

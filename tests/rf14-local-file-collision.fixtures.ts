import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export type LocalWorkspace = {
  cloudPath: string;
  name: string;
};

export async function createWorkspaceFixture() {
  const basePath = await mkdtemp(path.join(tmpdir(), "gobernanza-rf14-"));
  const workspace: LocalWorkspace = {
    cloudPath: `LOCAL:${basePath}`,
    name: "Pruebas RF-14",
  };

  return {
    basePath,
    workspace,
    cleanup: () => rm(basePath, { recursive: true, force: true }),
  };
}

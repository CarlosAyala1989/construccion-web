import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { estaAutorizacionRevocada } from "../src/lib/session-authorization";
import { obtenerUsuarioActivoSolicitud } from "../src/lib/document-access";
import { prisma } from "../src/lib/prisma";
import { opcionesAutenticacion } from "../src/lib/auth";

const usuarioActual = {
  isActive: true,
  role: "ADMIN",
  accessRole: "DESKTOP_SCANNER",
  authorizationVersion: 7,
};

const jwtActual = {
  role: "ADMIN",
  accessRole: "DESKTOP_SCANNER",
  authorizationVersion: 7,
};

function leerFuente(ruta: string) {
  return readFileSync(join(process.cwd(), ruta), "utf8");
}

test("F11 conserva un JWT solo cuando coincide con el estado persistido", () => {
  assert.equal(estaAutorizacionRevocada(usuarioActual, jwtActual), false);
});

test("F11 revoca JWT por baja, eliminacion, version o cambio de rol", () => {
  assert.equal(estaAutorizacionRevocada({ ...usuarioActual, isActive: false }, jwtActual), true);
  assert.equal(estaAutorizacionRevocada(null, jwtActual), true);
  assert.equal(estaAutorizacionRevocada({ ...usuarioActual, authorizationVersion: 8 }, jwtActual), true);
  assert.equal(estaAutorizacionRevocada({ ...usuarioActual, role: "EMPLOYEE" }, jwtActual), true);
  assert.equal(estaAutorizacionRevocada({ ...usuarioActual, accessRole: "WEB_VIEWER" }, jwtActual), true);
  assert.equal(estaAutorizacionRevocada(usuarioActual, { ...jwtActual, authorizationVersion: undefined }), true);
});

test("F11 el callback JWT revalida el usuario persistido en cada API", async () => {
  const userClient = prisma.user as unknown as {
    findUnique: (args: unknown) => Promise<unknown>;
  };
  const originalFindUnique = userClient.findUnique;
  const jwtCallback = opcionesAutenticacion.callbacks?.jwt as unknown as (args: {
    token: Record<string, unknown>;
  }) => Promise<Record<string, unknown>>;

  try {
    userClient.findUnique = async () => ({ ...usuarioActual, isActive: false });
    const deactivated = await jwtCallback({ token: { id: "usuario-1", ...jwtActual } });
    assert.equal(deactivated.authorizationRevoked, true);

    userClient.findUnique = async () => ({ ...usuarioActual, role: "EMPLOYEE" });
    const changedRole = await jwtCallback({ token: { id: "usuario-1", ...jwtActual } });
    assert.equal(changedRole.authorizationRevoked, true);

    userClient.findUnique = async () => ({ ...usuarioActual, authorizationVersion: 8 });
    const changedVersion = await jwtCallback({ token: { id: "usuario-1", ...jwtActual } });
    assert.equal(changedVersion.authorizationRevoked, true);
  } finally {
    userClient.findUnique = originalFindUnique;
  }
});

test("F11 las APIs de documentos rechazan JWT antiguos sin consultar solo por id", async () => {
  const userClient = prisma.user as unknown as {
    findUnique: (args: unknown) => Promise<unknown>;
  };
  const originalFindUnique = userClient.findUnique;
  let calls = 0;
  userClient.findUnique = async () => {
    calls += 1;
    return usuarioActual;
  };

  try {
    assert.equal(await obtenerUsuarioActivoSolicitud("usuario-1", undefined), null);
    assert.equal(calls, 0);
  } finally {
    userClient.findUnique = originalFindUnique;
  }
});

test("F11 las APIs directas y el proxy aplican la revocacion como capas independientes", () => {
  const documentRoutes = [
    "src/app/api/documents/route.ts",
    "src/app/api/documents/upload/route.ts",
    "src/app/api/documents/view/route.ts",
    "src/app/api/documents/workspaces/route.ts",
    "src/app/api/documents/password-options/route.ts",
  ];

  for (const route of documentRoutes) {
    const source = leerFuente(route);
    assert.match(source, /authorizationRevoked/);
    assert.match(source, /obtenerUsuarioActivoSolicitud\(session\.user\.id, session\.user\.authorizationVersion\)/);
  }

  const proxy = leerFuente("src/proxy.ts");
  assert.match(proxy, /prisma\.user\.findUnique/);
  assert.match(proxy, /estaAutorizacionRevocada\(currentUser, token\)/);
});

test("F11 incrementa authorizationVersion en eventos criticos", () => {
  const criticalSources = [
    "src/lib/user-status.ts",
    "src/app/api/users/[id]/route.ts",
    "src/app/api/users/[id]/reset-password/route.ts",
    "src/app/api/users/[id]/authenticator/route.ts",
    "src/app/api/workspaces/[id]/route.ts",
  ];

  for (const sourcePath of criticalSources) {
    assert.match(leerFuente(sourcePath), /authorizationVersion(?:\s*=|:)\s*\{ increment: 1 \}/);
  }
});

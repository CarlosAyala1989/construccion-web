import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";


const authenticatorRoute = readFileSync(
  "src/app/api/users/[id]/authenticator/route.ts",
  "utf8",
);
const pdfServer = readFileSync("src/lib/pdf-server.ts", "utf8");


test("F12 permite confirmar el TOTP propio antes de revocar la sesión anterior", () => {
  const post = authenticatorRoute.slice(
    authenticatorRoute.indexOf("export async function POST"),
    authenticatorRoute.indexOf("export async function PATCH"),
  );
  const patch = authenticatorRoute.slice(
    authenticatorRoute.indexOf("export async function PATCH"),
    authenticatorRoute.indexOf("export async function DELETE"),
  );

  assert.doesNotMatch(post, /authorizationVersion\s*:\s*\{\s*increment\s*:\s*1\s*\}/);
  assert.match(patch, /authorizationVersion\s*:\s*\{\s*increment\s*:\s*1\s*\}/);
});


test("F12 entrega a PDF.js URLs de recursos con esquema y barra final", () => {
  assert.match(pdfServer, /pathToFileURL/);
  assert.match(pdfServer, /"standard_fonts"\) \+ path\.sep/);
  assert.match(pdfServer, /"cmaps"\) \+ path\.sep/);
  assert.match(pdfServer, /\)\.href/);
});


test("F12 no incorpora tokens ni conmutadores QA en autenticación productiva", () => {
  const authSource = readFileSync("src/lib/auth.ts", "utf8");
  assert.doesNotMatch(authSource, /f10-test-token|f12-round-a-token|NODE_ENV\s*===\s*["']test["']/);
  assert.match(authSource, /process\.env\.AUTHENTICATOR_REQUIRED === "true"/);
});

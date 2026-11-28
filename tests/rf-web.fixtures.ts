import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import type { User, Workspace, SecurityPolicy } from "@prisma/client";
import type { Session } from "next-auth";
import { NextRequest } from "next/server";
import bcrypt from "bcrypt";
import { prisma } from "../src/lib/prisma";
import { authOptions } from "../src/lib/auth";

const loadModule = createRequire(import.meta.url);
const nextAuth = loadModule("next-auth/next") as { getServerSession: () => Promise<Session | null> };

export const TEST_PASSWORD = "clave-sintetica-rf";
export const TOTP_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

const cleanups = new WeakMap<TestContext, Array<() => void>>();

function onCleanup(context: TestContext, cleanup: () => void) {
  let callbacks = cleanups.get(context);
  if (!callbacks) {
    callbacks = [];
    cleanups.set(context, callbacks);
    context.after(() => {
      for (const restore of callbacks!.reverse()) restore();
    });
  }
  callbacks.push(cleanup);
}

export function replaceMethod(
  context: TestContext,
  target: object,
  name: string,
  implementation: (...args: never[]) => unknown,
) {
  // Prisma expone métodos mediante Proxy con descriptores vacíos; se reemplaza
  // la propiedad explícitamente y se restaura en orden inverso al terminar.
  const methods = target as Record<string, (...args: never[]) => unknown>;
  const original = methods[name];
  const replacement = context.mock.fn(implementation);
  methods[name] = replacement;
  onCleanup(context, () => { methods[name] = original; });
  return replacement;
}

export function setEnvironment(context: TestContext, name: string, value: string | undefined) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  onCleanup(context, () => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
}

export function userFixture(overrides: Partial<User> = {}): User {
  return {
    id: "usuario-1", name: "Visor de prueba", email: "visor@example.test",
    password: bcrypt.hashSync(TEST_PASSWORD, 4), role: "EMPLOYEE", isActive: true,
    accessRole: "WEB_VIEWER", documentAccessMode: "GLOBAL",
    twoFactorEnabled: false, twoFactorSecret: null, twoFactorConfirmedAt: null,
    createdAt: new Date(0), updatedAt: new Date(0), ...overrides,
  };
}

export async function webFixture(context: TestContext) {
  const directory = await mkdtemp(path.join(tmpdir(), "docuzen-web-rf-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const workspace: Workspace = {
    id: "espacio-1", name: "Obras", cloudPath: `LOCAL:${directory}`,
    cloudFolderId: null, cloudRefreshToken: null, defaultPassword: TEST_PASSWORD,
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  const state = {
    directory, workspace, user: userFixture(),
    session: { user: { id: "usuario-1", name: "Visor", email: "visor@example.test", role: "ADMIN", accessRole: "WEB_VIEWER" }, expires: "2099-01-01" } as Session | null,
    authorizedWorkspace: true,
    workspaceCount: 1,
    policies: [] as SecurityPolicy[],
    grants: [] as Array<Record<string, unknown>>,
    users: [] as Array<User & { workspaces: unknown[]; documentPasswordGrants: unknown[] }>,
    audits: [] as Array<Record<string, unknown>>,
    config: { compressionEnabled: false, compressionThresholdMb: 10 },
  };
  replaceMethod(context, nextAuth, "getServerSession", async () => state.session);
  replaceMethod(context, prisma.user, "findUnique", async ({ where }: { where: { id?: string; email?: string } }) => {
    if (where.id === state.user.id || where.email === state.user.email) return state.user;
    return state.users.find(user => user.id === where.id || user.email === where.email) ?? null;
  });
  replaceMethod(context, prisma.user, "create", async ({ data }: { data: Partial<User> & { workspaces: { connect: Array<{ id: string }> } } }) => {
    const user = {
      ...userFixture(), ...data, id: `creado-${state.users.length + 1}`,
      workspaces: data.workspaces.connect.map(item => ({ id: item.id })), documentPasswordGrants: [],
    };
    state.users.push(user);
    return user;
  });
  replaceMethod(context, prisma.workspace, "count", async () => state.workspaceCount);
  replaceMethod(context, prisma.workspace, "findFirst", async ({ where }: { where: { id: string } }) =>
    state.authorizedWorkspace && where.id === workspace.id ? workspace : null);
  replaceMethod(context, prisma.workspace, "findMany", async () => [workspace]);
  replaceMethod(context, prisma.securityPolicy, "findMany", async () => state.policies);
  replaceMethod(context, prisma.securityPolicy, "findFirst", async ({ where }: { where: { id: string } }) =>
    state.policies.find(policy => policy.id === where.id) ?? null);
  replaceMethod(context, prisma.documentPasswordGrant, "findMany", async () => state.grants);
  replaceMethod(context, prisma.documentPasswordGrant, "findUnique", async () => state.grants[0] ?? null);
  replaceMethod(context, prisma.documentPasswordGrant, "deleteMany", async () => {
    state.grants.length = 0;
    return { count: 0 };
  });
  replaceMethod(context, prisma.documentPasswordGrant, "createMany", async ({ data }: { data: Array<Record<string, unknown>> }) => {
    state.grants.push(...data);
    return { count: data.length };
  });
  replaceMethod(context, prisma, "$transaction", async (operations: Promise<unknown>[]) => Promise.all(operations));
  replaceMethod(context, prisma.config, "findFirst", async () => state.config);
  replaceMethod(context, prisma.auditLog, "create", async ({ data }: { data: Record<string, unknown> }) => {
    state.audits.push(data);
    return data;
  });
  // Cualquier red no declarada debe fallar; nunca se contactan servicios reales.
  context.mock.method(globalThis, "fetch", async () => { throw new Error("Red externa deshabilitada en pruebas RF"); });
  return state;
}

export function createUserBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Nuevo operador", email: "nuevo@example.test", password: TEST_PASSWORD,
    workspaceIds: ["espacio-1"], ...overrides,
  };
}

export function jsonRequest(body: unknown) {
  return new Request("http://localhost/api/users", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function pdfFixture(pageCount = 1) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pageCount} /Kids [${Array.from({ length: pageCount }, (_, index) => `${index + 3} 0 R`).join(" ")}] >>`,
    ...Array.from({ length: pageCount }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> >>"),
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

export function uploadRequest(buffer = pdfFixture(), fields: Record<string, string> = {}) {
  const form = new FormData();
  form.set("workspaceId", "espacio-1");
  form.set("file", new File([new Uint8Array(buffer)], "acta.pdf", { type: "application/pdf" }));
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return new NextRequest("http://localhost/api/documents/upload", { method: "POST", body: form });
}

export function viewRequest(fileId: string, workspaceId = "espacio-1") {
  const parameters = new URLSearchParams({ fileId, workspaceId });
  return new NextRequest(`http://localhost/api/documents/view?${parameters}`);
}

type TestCredentials = Partial<Record<"email" | "password" | "captchaToken" | "totpCode", string>>;

export async function authorize(credentials: TestCredentials) {
  const provider = authOptions.providers[0] as unknown as {
    options: { authorize: (credentials: TestCredentials) => Promise<User | null> };
  };
  return provider.options.authorize(credentials);
}

export function allowCaptcha(context: TestContext) {
  setEnvironment(context, "RECAPTCHA_SECRET_KEY", "captcha-servidor-sintetico");
  return context.mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
}

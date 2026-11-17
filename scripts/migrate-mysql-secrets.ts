import { PrismaClient } from "@prisma/client";
import {
  cifrarCampoSecreto,
  descifrarCampoSecreto,
  requiereRecifradoSecreto,
} from "../src/lib/mysql-secrets";

if (process.env.DOCUZEN_SECRET_MIGRATION_ENV !== "QA") {
  throw new Error("Migración bloqueada: define DOCUZEN_SECRET_MIGRATION_ENV=QA de forma explícita.");
}
const expectedDatabase = String(process.env.DOCUZEN_SECRET_MIGRATION_DATABASE || "").trim();
let configuredDatabase = "";
try {
  configuredDatabase = new URL(process.env.DATABASE_URL || "").pathname.replace(/^\//, "");
} catch {
  throw new Error("DATABASE_URL no es válida.");
}
if (!expectedDatabase || configuredDatabase !== expectedDatabase) {
  throw new Error("Migración bloqueada: la base de datos no coincide con DOCUZEN_SECRET_MIGRATION_DATABASE.");
}

const prisma = new PrismaClient();
const counts = { users: 0, workspaces: 0, policies: 0, configs: 0 };

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, twoFactorSecret: true } });
  for (const row of users) {
    if (!row.twoFactorSecret || !requiereRecifradoSecreto(row.twoFactorSecret)) continue;
    const plaintext = descifrarCampoSecreto("User", "twoFactorSecret", row.id, row.twoFactorSecret)!;
    await prisma.user.update({
      where: { id: row.id },
      data: { twoFactorSecret: cifrarCampoSecreto("User", "twoFactorSecret", row.id, plaintext) },
    });
    counts.users += 1;
  }

  const workspaces = await prisma.workspace.findMany({
    select: { id: true, defaultPassword: true, cloudRefreshToken: true },
  });
  for (const row of workspaces) {
    const data: { defaultPassword?: string; cloudRefreshToken?: string } = {};
    if (requiereRecifradoSecreto(row.defaultPassword)) {
      const plaintext = descifrarCampoSecreto("Workspace", "defaultPassword", row.id, row.defaultPassword)!;
      data.defaultPassword = cifrarCampoSecreto("Workspace", "defaultPassword", row.id, plaintext)!;
    }
    if (row.cloudRefreshToken && requiereRecifradoSecreto(row.cloudRefreshToken)) {
      const plaintext = descifrarCampoSecreto("Workspace", "cloudRefreshToken", row.id, row.cloudRefreshToken)!;
      data.cloudRefreshToken = cifrarCampoSecreto("Workspace", "cloudRefreshToken", row.id, plaintext)!;
    }
    if (Object.keys(data).length) {
      await prisma.workspace.update({ where: { id: row.id }, data });
      counts.workspaces += 1;
    }
  }

  const policies = await prisma.securityPolicy.findMany({ select: { id: true, password: true } });
  for (const row of policies) {
    if (!requiereRecifradoSecreto(row.password)) continue;
    const plaintext = descifrarCampoSecreto("SecurityPolicy", "password", row.id, row.password)!;
    await prisma.securityPolicy.update({
      where: { id: row.id },
      data: { password: cifrarCampoSecreto("SecurityPolicy", "password", row.id, plaintext)! },
    });
    counts.policies += 1;
  }

  const configs = await prisma.config.findMany({ select: { id: true, cloudCredentials: true } });
  for (const row of configs) {
    if (!row.cloudCredentials || !requiereRecifradoSecreto(row.cloudCredentials)) continue;
    const plaintext = descifrarCampoSecreto("Config", "cloudCredentials", row.id, row.cloudCredentials)!;
    await prisma.config.update({
      where: { id: row.id },
      data: { cloudCredentials: cifrarCampoSecreto("Config", "cloudCredentials", row.id, plaintext) },
    });
    counts.configs += 1;
  }

  console.log(JSON.stringify({ success: true, migratedRows: counts }));
}

main()
  .finally(() => prisma.$disconnect())
  .catch(error => {
    console.error(error instanceof Error ? error.message : "Falló la migración de secretos.");
    process.exitCode = 1;
  });

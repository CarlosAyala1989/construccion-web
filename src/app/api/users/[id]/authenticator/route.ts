// RF-19

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador } from "@/lib/admin-session";
import { crearConfiguracionAutenticador, crearSecretoTotp, verificarCodigoTotp } from "@/lib/totp";
import { cifrarCampoSecreto, descifrarCampoSecreto } from "@/lib/mysql-secrets";

export const runtime = "nodejs";

/** Gestiona admin sesión en el contexto de users/[id]/authenticator. */
async function requireAdminSession() {
  return obtenerSesionAdministrador();
}

/** Resuelve la petición HTTP POST de users/[id]/authenticator y devuelve el resultado o error correspondiente. */
export async function POST(_request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();

  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const { id } = await props.params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    const storedSecret = descifrarCampoSecreto("User", "twoFactorSecret", id, user.twoFactorSecret);
    const secret = user.twoFactorEnabled && storedSecret ? storedSecret : crearSecretoTotp();
    const setup = await crearConfiguracionAutenticador(user.email, secret);

    if (!user.twoFactorEnabled) {
      await prisma.user.update({
        where: { id },
        data: {
          twoFactorSecret: cifrarCampoSecreto("User", "twoFactorSecret", id, secret),
          twoFactorEnabled: false,
          twoFactorConfirmedAt: null,
          authorizationVersion: { increment: 1 },
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "AUTHENTICATOR_SETUP_STARTED",
        details: `Configuración de Authenticator iniciada para ${user.name} (${user.email})`,
        status: "SUCCESS",
      },
    });

    return NextResponse.json({
      email: user.email,
      twoFactorEnabled: user.twoFactorEnabled,
      secret: setup.secret,
      otpauthUrl: setup.otpauthUrl,
      qrCodeDataUrl: setup.qrCodeDataUrl,
    });
  } catch {
    return NextResponse.json({ error: "Error al generar Authenticator" }, { status: 500 });
  }
}

/** Resuelve la petición HTTP PATCH de users/[id]/authenticator y devuelve el resultado o error correspondiente. */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();

  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const { id } = await props.params;
    const { code } = await request.json();
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        twoFactorSecret: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    const secret = descifrarCampoSecreto("User", "twoFactorSecret", id, user.twoFactorSecret);
    const isValidCode = await verificarCodigoTotp(secret, code);

    if (!isValidCode) {
      return NextResponse.json({ error: "Código Authenticator inválido o vencido." }, { status: 400 });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        twoFactorEnabled: true,
        twoFactorConfirmedAt: new Date(),
        authorizationVersion: { increment: 1 },
      },
      select: {
        id: true,
        twoFactorEnabled: true,
        twoFactorConfirmedAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "AUTHENTICATOR_ENABLED",
        details: `Authenticator activado para ${user.name} (${user.email})`,
        status: "SUCCESS",
      },
    });

    return NextResponse.json(updatedUser);
  } catch {
    return NextResponse.json({ error: "Error al confirmar Authenticator" }, { status: 500 });
  }
}

/** Resuelve la petición HTTP DELETE de users/[id]/authenticator y devuelve el resultado o error correspondiente. */
export async function DELETE(_request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();

  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const { id } = await props.params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    await prisma.user.update({
      where: { id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorConfirmedAt: null,
        authorizationVersion: { increment: 1 },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "AUTHENTICATOR_DISABLED",
        details: `Authenticator desactivado para ${user.name} (${user.email})`,
        status: "SUCCESS",
      },
    });

    return NextResponse.json({ twoFactorEnabled: false, twoFactorConfirmedAt: null });
  } catch {
    return NextResponse.json({ error: "Error al desactivar Authenticator" }, { status: 500 });
  }
}

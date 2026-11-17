/**
 * API policies: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import type { Prisma } from "@prisma/client";
import { interpretarNuevaPolitica } from "@/lib/request-validation";
import { sanitizarPoliticaAdministrativa } from "@/lib/admin-public-data";

/** Resuelve la petición HTTP GET de policies y devuelve el resultado o error correspondiente. */
export async function GET(request: NextRequest) {
  const session = await getServerSession(opcionesAutenticacion);
  
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");

  const where: Prisma.SecurityPolicyWhereInput = {};
  if (workspaceId) where.workspaceId = workspaceId;

  const policies = await prisma.securityPolicy.findMany({
    where,
    orderBy: { priority: "desc" },
    include: {
      workspace: { select: { name: true } }
    }
  });

  return NextResponse.json(policies.map(sanitizarPoliticaAdministrativa));
}

/** Resuelve la petición HTTP POST de policies y devuelve el resultado o error correspondiente. */
export async function POST(request: Request) {
  const session = await getServerSession(opcionesAutenticacion);
  
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    let requestBody: unknown;
    try {
      requestBody = await request.json();
    } catch {
      return NextResponse.json({ error: "El cuerpo JSON de la solicitud no es v\u00e1lido." }, { status: 400 });
    }
    const parsedPayload = interpretarNuevaPolitica(requestBody);
    if (!parsedPayload.ok) {
      return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
    }
    const { type, target, password, priority, workspaceId } = parsedPayload.value;

    if (workspaceId) {
      const workspaceExists = await prisma.workspace.count({ where: { id: workspaceId } });
      if (workspaceExists !== 1) {
        return NextResponse.json({ error: "El espacio de trabajo no existe." }, { status: 400 });
      }
    }

    const newPolicy = await prisma.securityPolicy.create({
      data: {
        type, // "SEMANTIC" | "VISUAL"
        target,
        password,
        priority,
        workspaceId,
      }
    });

    // Registra el evento en la bitácora de auditoría.
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "POLICY_CREATED",
        details: `Política ${type} creada: "${target}" con prioridad ${priority}`,
        status: "SUCCESS",
        workspaceId,
      }
    });

    return NextResponse.json(sanitizarPoliticaAdministrativa(newPolicy), { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al crear política de seguridad" }, { status: 500 });
  }
}

/** Resuelve la petición HTTP DELETE de policies y devuelve el resultado o error correspondiente. */
export async function DELETE(request: Request) {
  const session = await getServerSession(opcionesAutenticacion);
  
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Se requiere el ID de la política" }, { status: 400 });
    }

    const policy = await prisma.securityPolicy.delete({ where: { id } });

    // Registra el evento en la bitácora de auditoría.
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "POLICY_DELETED",
        details: `Política ${policy.type} eliminada: "${policy.target}"`,
        status: "SUCCESS",
      }
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Error al eliminar política" }, { status: 500 });
  }
}

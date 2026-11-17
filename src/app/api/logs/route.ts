/**
 * API logs: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import type { Prisma } from "@prisma/client";
import { autenticarSincronizacion } from "@/lib/sync-auth";
import { interpretarPaginacionBitacora } from "@/lib/request-validation";
import {
  construirIdAuditoriaSincronizacion,
  interpretarIdOperacion,
} from "@/lib/sync-idempotency";

// GET /api/logs — Visor forense de bitácoras de auditoría con filtros.
export async function GET(request: NextRequest) {
  const session = await obtenerSesionAdministrador();

  if (!session) return respuestaAdministradorNoAutorizado();

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  const status = searchParams.get("status");
  const workspaceId = searchParams.get("workspaceId");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const pagination = interpretarPaginacionBitacora(searchParams.get("page"), searchParams.get("limit"));
  if (!pagination.ok) {
    return NextResponse.json({ error: pagination.error }, { status: 400 });
  }
  const { page, limit } = pagination.value;

  // Construye la cláusula where de forma dinámica.
  const where: Prisma.AuditLogWhereInput = {};

  if (userId) where.userId = userId;
  if (status) where.status = status;
  if (workspaceId) where.workspaceId = workspaceId;
  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) where.createdAt.gte = new Date(dateFrom);
    if (dateTo) where.createdAt.lte = new Date(dateTo + "T23:59:59.999Z");
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        workspace: {
          select: { name: true }
        }
      }
    }),
    prisma.auditLog.count({ where }),
  ]);

  return NextResponse.json({
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    }
  });
}

// POST /api/logs — Crea una entrada de auditoría (usada por la sincronización de escritorio).
export async function POST(request: Request) {
  const authError = autenticarSincronizacion(request);
  if (authError) return authError;

  try {
    const data = await request.json();
    const { operationId, userId, userName, action, details, status, workspaceId } = data;
    const parsedOperationId = interpretarIdOperacion(operationId);
    if (!parsedOperationId.ok) {
      return NextResponse.json({ error: parsedOperationId.error }, { status: 400 });
    }
    if (typeof action !== "string" || !action.trim()) {
      return NextResponse.json({ error: "action es obligatorio." }, { status: 400 });
    }
    const id = construirIdAuditoriaSincronizacion("log", parsedOperationId.value);

    const created = await prisma.auditLog.createMany({
      data: [{
        id,
        userId,
        userName,
        action: action.trim(),
        details: typeof details === "string" ? details : (JSON.stringify(details) ?? "null"),
        status: status || "SUCCESS",
        workspaceId,
      }],
      skipDuplicates: true,
    });

    return NextResponse.json({
      success: true,
      logId: id,
      duplicate: created.count === 0,
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al crear registro de auditoría" }, { status: 500 });
  }
}

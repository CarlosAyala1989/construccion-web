/**
 * API logs: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import type { Prisma } from "@prisma/client";
import { autenticarSincronizacion } from "@/lib/sync-auth";
import { interpretarPaginacionBitacora } from "@/lib/request-validation";

// GET /api/logs — Visor forense de bitácoras de auditoría con filtros.
export async function GET(request: NextRequest) {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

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
    const { userId, userName, action, details, status, workspaceId } = data;

    const log = await prisma.auditLog.create({
      data: {
        userId,
        userName,
        action,
        details,
        status: status || "SUCCESS",
        workspaceId,
      }
    });

    return NextResponse.json(log, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al crear registro de auditoría" }, { status: 500 });
  }
}

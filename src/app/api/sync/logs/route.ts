/** API sync/logs: persiste lotes de bitácora del cliente de escritorio autenticado. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { autenticarSincronizacion } from "@/lib/sync-auth";
import {
  construirIdAuditoriaSincronizacion,
  interpretarIdOperacion,
  MAXIMO_OPERACIONES_SINCRONIZACION,
} from "@/lib/sync-idempotency";

type BitacoraSincronizacion = {
  operationId?: unknown;
  userId?: string | null;
  userName?: string | null;
  action: string;
  details: unknown;
  status?: string;
  workspaceId?: string | null;
};

export async function POST(request: Request) {
  const authError = autenticarSincronizacion(request);
  if (authError) return authError;

  try {
    const data = (await request.json()) as { logs?: BitacoraSincronizacion[] };
    const { logs } = data;

    if (!Array.isArray(logs) || logs.length === 0) {
      return NextResponse.json({ error: "Se requiere un array de logs" }, { status: 400 });
    }
    if (logs.length > MAXIMO_OPERACIONES_SINCRONIZACION) {
      return NextResponse.json(
        { error: `El lote no puede superar ${MAXIMO_OPERACIONES_SINCRONIZACION} registros.` },
        { status: 400 },
      );
    }

    const records = [];
    for (const log of logs) {
      const operationId = interpretarIdOperacion(log.operationId);
      if (!operationId.ok) {
        return NextResponse.json({ error: operationId.error }, { status: 400 });
      }
      if (typeof log.action !== "string" || !log.action.trim()) {
        return NextResponse.json({ error: "action es obligatorio." }, { status: 400 });
      }
      records.push({
          id: construirIdAuditoriaSincronizacion("log", operationId.value),
          userId: log.userId,
          userName: log.userName,
          action: log.action.trim(),
          details: typeof log.details === "string" ? log.details : (JSON.stringify(log.details) ?? "null"),
          status: log.status || "SUCCESS",
          workspaceId: log.workspaceId,
      });
    }

    const created = await prisma.auditLog.createMany({
      data: records,
      skipDuplicates: true,
    });
    return NextResponse.json({
      success: true,
      received: records.length,
      created: created.count,
      duplicates: records.length - created.count,
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al sincronizar logs" }, { status: 500 });
  }
}

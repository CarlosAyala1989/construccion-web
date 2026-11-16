/** API sync/logs: persiste lotes de bitácora del cliente de escritorio autenticado. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { autenticarSincronizacion } from "@/lib/sync-auth";

type BitacoraSincronizacion = {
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

    const created = await prisma.$transaction(
      logs.map(log => prisma.auditLog.create({
        data: {
          userId: log.userId,
          userName: log.userName,
          action: log.action,
          details: typeof log.details === "string" ? log.details : JSON.stringify(log.details),
          status: log.status || "SUCCESS",
          workspaceId: log.workspaceId,
        },
      })),
    );

    return NextResponse.json({ success: true, count: created.length }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al sincronizar logs" }, { status: 500 });
  }
}

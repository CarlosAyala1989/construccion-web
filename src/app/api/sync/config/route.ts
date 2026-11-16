/** API sync/config: entrega configuración al cliente de escritorio autenticado. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { autenticarSincronizacion } from "@/lib/sync-auth";

export async function GET(request: Request) {
  const authError = autenticarSincronizacion(request);
  if (authError) return authError;

  try {
    const [workspaces, policies, config, nomenclatures] = await Promise.all([
      prisma.workspace.findMany({
        include: {
          users: { select: { id: true, email: true, name: true, isActive: true } },
        },
      }),
      prisma.securityPolicy.findMany({ orderBy: { priority: "desc" } }),
      prisma.config.findFirst(),
      prisma.nomenclatureField.findMany({ orderBy: { fieldOrder: "asc" } }),
    ]);

    return NextResponse.json({
      workspaces,
      policies,
      config: config || {
        compressionEnabled: false,
        compressionThresholdMb: 10,
        deleteLocalAfterUpload: false,
        cloudProvider: "MANUAL",
      },
      nomenclatures,
      syncedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: "Error al obtener configuración" }, { status: 500 });
  }
}

/** API sync/upload: registra cargas informadas por el cliente de escritorio autenticado. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { autenticarSincronizacion } from "@/lib/sync-auth";
import {
  construirIdAuditoriaSincronizacion,
  interpretarIdOperacion,
} from "@/lib/sync-idempotency";

export async function POST(request: Request) {
  const authError = autenticarSincronizacion(request);
  if (authError) return authError;

  try {
    const data = await request.json();
    const {
      operationId,
      userId, userName, workspaceId, fileName, originalName, cloudDestination,
      encryptionApplied, encryptionType, policyId, fileSizeMb, compressed,
    } = data;
    const parsedOperationId = interpretarIdOperacion(operationId);
    if (!parsedOperationId.ok) {
      return NextResponse.json({ error: parsedOperationId.error }, { status: 400 });
    }
    const logId = construirIdAuditoriaSincronizacion("upload", parsedOperationId.value);

    const created = await prisma.auditLog.createMany({
      data: [{
        id: logId,
        userId,
        userName: userName || "Desktop Client",
        action: "DOCUMENT_UPLOADED",
        details: JSON.stringify({
          fileName, originalName, cloudDestination, encryptionApplied, encryptionType,
          policyId, fileSizeMb, compressed, uploadedAt: new Date().toISOString(),
        }),
        status: "SUCCESS",
        workspaceId,
      }],
      skipDuplicates: true,
    });

    return NextResponse.json({
      success: true,
      logId,
      duplicate: created.count === 0,
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al registrar subida" }, { status: 500 });
  }
}

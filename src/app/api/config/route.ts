/**
 * Ruta API config: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import { interpretarActualizacionConfiguracion } from "@/lib/request-validation";
import { sanitizarConfiguracionAdministrativa } from "@/lib/admin-public-data";
import { randomUUID } from "node:crypto";
import { cifrarCampoSecreto } from "@/lib/mysql-secrets";

// GET /api/config — Obtiene la configuración actual del sistema.
export async function GET() {
  const session = await obtenerSesionAdministrador();

  if (!session) return respuestaAdministradorNoAutorizado();

  // Obtiene la configuración existente o crea una predeterminada.
  let config = await prisma.config.findFirst();

  if (!config) {
    config = await prisma.config.create({
      data: {
        compressionEnabled: false,
        compressionThresholdMb: 10,
        deleteLocalAfterUpload: false,
        cloudProvider: "MANUAL",
      }
    });
  }

  return NextResponse.json(sanitizarConfiguracionAdministrativa(config));
}

// PATCH /api/config — Actualiza la configuración del sistema.
export async function PATCH(request: Request) {
  const session = await obtenerSesionAdministrador();

  if (!session) return respuestaAdministradorNoAutorizado();

  try {
    let requestBody: unknown;
    try {
      requestBody = await request.json();
    } catch {
      return NextResponse.json({ error: "El cuerpo JSON de la solicitud no es v\u00e1lido." }, { status: 400 });
    }
    const parsedPayload = interpretarActualizacionConfiguracion(requestBody);
    if (!parsedPayload.ok) {
      return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
    }
    const data = parsedPayload.value;
    const {
      compressionEnabled,
      compressionThresholdMb,
      deleteLocalAfterUpload,
      cloudProvider,
      cloudCredentials,
    } = data;

    let config = await prisma.config.findFirst();

    if (!config) {
      const configId = randomUUID();
      config = await prisma.config.create({
        data: {
          id: configId,
          compressionEnabled: compressionEnabled ?? false,
          compressionThresholdMb: compressionThresholdMb ?? 10,
          deleteLocalAfterUpload: deleteLocalAfterUpload ?? false,
          cloudProvider: cloudProvider ?? "MANUAL",
          cloudCredentials: cloudCredentials === undefined
            ? undefined
            : cifrarCampoSecreto("Config", "cloudCredentials", configId, cloudCredentials),
        }
      });
    } else {
      config = await prisma.config.update({
        where: { id: config.id },
        data: {
          ...(compressionEnabled !== undefined && { compressionEnabled }),
          ...(compressionThresholdMb !== undefined && { compressionThresholdMb }),
          ...(deleteLocalAfterUpload !== undefined && { deleteLocalAfterUpload }),
          ...(cloudProvider !== undefined && { cloudProvider }),
          ...(cloudCredentials !== undefined && {
            cloudCredentials: cifrarCampoSecreto("Config", "cloudCredentials", config.id, cloudCredentials),
          }),
        }
      });
    }

    // Registra el cambio de configuración en la bitácora.
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "CONFIG_UPDATED",
        details: JSON.stringify({
          compressionEnabled: config.compressionEnabled,
          compressionThresholdMb: config.compressionThresholdMb,
          deleteLocalAfterUpload: config.deleteLocalAfterUpload,
          cloudProvider: config.cloudProvider,
        }),
        status: "SUCCESS",
      }
    });

    return NextResponse.json(sanitizarConfiguracionAdministrativa(config));
  } catch {
    return NextResponse.json({ error: "Error al actualizar configuración" }, { status: 500 });
  }
}

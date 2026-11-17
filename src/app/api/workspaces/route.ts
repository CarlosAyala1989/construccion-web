/**
 * Controlador de workspaces: valida la petición y devuelve su resultado HTTP.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import { obtenerTokenAccesoDrive, obtenerEstadoErrorGoogleDrive } from "@/lib/google-drive";
import { sanitizarEspacioAdministrativo } from "@/lib/admin-public-data";
import { interpretarRutaDestinoDisponible } from "@/lib/request-validation";
import { randomUUID } from "node:crypto";
import { cifrarCampoSecreto } from "@/lib/mysql-secrets";

/** Procesa GET para workspaces y produce la respuesta HTTP. */
export async function GET() {
  const session = await obtenerSesionAdministrador();
  
  if (!session) return respuestaAdministradorNoAutorizado();

  const workspaces = await prisma.workspace.findMany({
    orderBy: { name: "asc" }
  });

  return NextResponse.json(workspaces.map(sanitizarEspacioAdministrativo));
}

/** Procesa POST para workspaces y produce la respuesta HTTP. */
export async function POST(request: Request) {
  const session = await obtenerSesionAdministrador();
  
  if (!session) return respuestaAdministradorNoAutorizado();

  try {
    const data = await request.json();
    const { name, defaultPassword, cloudFolderId, cloudRefreshToken } = data;
    const parsedCloudPath = interpretarRutaDestinoDisponible(data.cloudPath);
    if (!parsedCloudPath.ok) {
      return NextResponse.json({ error: parsedCloudPath.error }, { status: 400 });
    }
    const cloudPath = parsedCloudPath.value;
    const isGoogleDrive = String(cloudPath || "").startsWith("Google Drive:") || String(cloudPath || "").startsWith("Drive:");

    if (isGoogleDrive) {
      if (!cloudFolderId || !cloudRefreshToken) {
        return NextResponse.json(
          { error: "Carpeta y refresh token de Google Drive requeridos" },
          { status: 400 }
        );
      }

      await obtenerTokenAccesoDrive(cloudRefreshToken);
    }

    const workspaceId = randomUUID();
    const newWorkspace = await prisma.workspace.create({
      data: {
        id: workspaceId,
        name,
        cloudPath,
        defaultPassword: cifrarCampoSecreto("Workspace", "defaultPassword", workspaceId, defaultPassword)!,
        cloudFolderId: cloudFolderId || null,
        cloudRefreshToken: cloudRefreshToken
          ? cifrarCampoSecreto("Workspace", "cloudRefreshToken", workspaceId, cloudRefreshToken)
          : null,
      }
    });

    // Registra en la bitácora la creación del espacio de trabajo.
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "WORKSPACE_CREATED",
        details: `Espacio de trabajo creado: ${name} (Ruta: ${cloudPath})`,
        status: "SUCCESS",
      }
    });

    return NextResponse.json(sanitizarEspacioAdministrativo(newWorkspace), { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al crear espacio de trabajo" },
      { status: obtenerEstadoErrorGoogleDrive(error) }
    );
  }
}

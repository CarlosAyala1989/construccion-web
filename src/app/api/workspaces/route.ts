/**
 * Controlador de workspaces: valida la petición y devuelve su resultado HTTP.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import { obtenerTokenAccesoDrive, obtenerEstadoErrorGoogleDrive } from "@/lib/google-drive";
import { sanitizarEspacioAdministrativo } from "@/lib/admin-public-data";

/** Procesa GET para workspaces y produce la respuesta HTTP. */
export async function GET() {
  const session = await getServerSession(opcionesAutenticacion);
  
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const workspaces = await prisma.workspace.findMany({
    orderBy: { name: "asc" }
  });

  return NextResponse.json(workspaces.map(sanitizarEspacioAdministrativo));
}

/** Procesa POST para workspaces y produce la respuesta HTTP. */
export async function POST(request: Request) {
  const session = await getServerSession(opcionesAutenticacion);
  
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    const data = await request.json();
    const { name, cloudPath, defaultPassword, cloudFolderId, cloudRefreshToken } = data;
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

    const newWorkspace = await prisma.workspace.create({
      data: {
        name,
        cloudPath,
        defaultPassword,
        cloudFolderId: cloudFolderId || null,
        cloudRefreshToken: cloudRefreshToken || null,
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

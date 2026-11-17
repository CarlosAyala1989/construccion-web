/**
 * Ruta API documents: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import { obtenerEspacioTrabajoAutorizado, obtenerUsuarioActivoSolicitud, puedeUsarDocumentosWeb } from "@/lib/document-access";
import { listarCarpetaLocal, obtenerProveedorEspacioTrabajo } from "@/lib/document-storage";
import { DRIVE_FOLDER_MIME_TYPE, obtenerTokenAccesoDrive, obtenerMetadatosArchivoDrive, obtenerEstadoErrorGoogleDrive, estaElementoDriveEnCarpeta, listarCarpetaDrive } from "@/lib/google-drive";

export const runtime = "nodejs";

// RF-18
export async function GET(request: NextRequest) {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session?.user?.id || session.user.authorizationRevoked) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const user = await obtenerUsuarioActivoSolicitud(session.user.id, session.user.authorizationVersion);
  if (!user?.isActive || !puedeUsarDocumentosWeb(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const requestedFolderId = request.nextUrl.searchParams.get("folderId") || "";
  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId requerido" }, { status: 400 });
  }

  const workspace = await obtenerEspacioTrabajoAutorizado(user, workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "No tienes acceso a este espacio" }, { status: 403 });
  }

  try {
    const provider = obtenerProveedorEspacioTrabajo(workspace);

    if (provider === "GOOGLE_DRIVE") {
      const accessToken = await obtenerTokenAccesoDrive(workspace.cloudRefreshToken || "");
      const rootFolderId = workspace.cloudFolderId || "";
      const folderId = requestedFolderId || rootFolderId;
      const allowed = await estaElementoDriveEnCarpeta(folderId, rootFolderId, accessToken);
      if (!allowed) {
        return NextResponse.json({ error: "Carpeta fuera del espacio autorizado" }, { status: 403 });
      }

      const folderMetadata = folderId === rootFolderId
        ? null
        : await obtenerMetadatosArchivoDrive(folderId, accessToken);
      if (folderMetadata && folderMetadata.mimeType !== DRIVE_FOLDER_MIME_TYPE) {
        return NextResponse.json({ error: "La ruta solicitada no es una carpeta" }, { status: 400 });
      }

      const items = await listarCarpetaDrive(folderId, accessToken);
      const folders = items.filter(item => item.mimeType === DRIVE_FOLDER_MIME_TYPE);
      const files = items.filter(item => item.mimeType === "application/pdf");

      return NextResponse.json({
        workspace: { id: workspace.id, name: workspace.name, provider },
        currentFolder: {
          id: requestedFolderId,
          name: folderMetadata?.name || workspace.name,
          isRoot: folderId === rootFolderId,
        },
        folders: folders.map(folder => ({ ...folder, provider })),
        files: files.map(file => ({ ...file, provider })),
      });
    }

    if (provider === "LOCAL") {
      const listing = await listarCarpetaLocal(workspace, requestedFolderId);
      return NextResponse.json({
        workspace: { id: workspace.id, name: workspace.name, provider },
        ...listing,
      });
    }

    return NextResponse.json(
      { error: "Este espacio no tiene un repositorio web compatible configurado." },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al listar documentos" },
      { status: obtenerEstadoErrorGoogleDrive(error) }
    );
  }
}

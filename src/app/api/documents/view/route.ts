/**
 * Ruta API documents/view: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import {
  ACCESO_DOCUMENTOS_GLOBAL,
  obtenerContrasenasCandidatasUsuario,
  obtenerEspacioTrabajoAutorizado,
  obtenerUsuarioActivoSolicitud,
  puedeUsarDocumentosWeb,
} from "@/lib/document-access";
import { leerPdfLocal, obtenerProveedorEspacioTrabajo } from "@/lib/document-storage";
import { DRIVE_SHA256_PROPERTY, descargarArchivoDrive, obtenerTokenAccesoDrive, obtenerMetadatosArchivoDrive, obtenerEstadoErrorGoogleDrive, estaElementoDriveEnCarpeta, verificarSha256ArchivoDrive } from "@/lib/google-drive";
import { obtenerEstadoErrorProcesamientoPdf, renderizarImagenesPdfParaVisualizacion } from "@/lib/pdf-server";
import { prisma } from "@/lib/prisma";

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
  const fileId = request.nextUrl.searchParams.get("fileId");

  if (!workspaceId || !fileId) {
    return NextResponse.json({ error: "workspaceId y fileId son requeridos" }, { status: 400 });
  }

  const workspace = await obtenerEspacioTrabajoAutorizado(user, workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "No tienes acceso a este espacio" }, { status: 403 });
  }

  try {
    const provider = obtenerProveedorEspacioTrabajo(workspace);
    let fileName = "documento.pdf";
    let encryptedPdf: Buffer;

    if (provider === "GOOGLE_DRIVE") {
      const accessToken = await obtenerTokenAccesoDrive(workspace.cloudRefreshToken || "");
      const metadata = await obtenerMetadatosArchivoDrive(fileId, accessToken);
      const allowed = await estaElementoDriveEnCarpeta(
        fileId,
        workspace.cloudFolderId || "",
        accessToken,
      );

      if (metadata.mimeType !== "application/pdf" || !allowed) {
        return NextResponse.json({ error: "Documento fuera del espacio autorizado" }, { status: 403 });
      }

      fileName = metadata.name;
      encryptedPdf = await descargarArchivoDrive(fileId, accessToken);
      verificarSha256ArchivoDrive(encryptedPdf, metadata.appProperties?.[DRIVE_SHA256_PROPERTY]);
    } else if (provider === "LOCAL") {
      const localFile = await leerPdfLocal(workspace, fileId);
      fileName = localFile.name;
      encryptedPdf = localFile.buffer;
    } else {
      return NextResponse.json(
        { error: "Este espacio no tiene un repositorio web compatible configurado." },
        { status: 400 }
      );
    }

    const candidates = await obtenerContrasenasCandidatasUsuario(user, workspace);
    if (user.role !== "ADMIN" && user.documentAccessMode !== ACCESO_DOCUMENTOS_GLOBAL && candidates.length === 0) {
      return NextResponse.json({ error: "No tienes contraseñas autorizadas para este espacio." }, { status: 403 });
    }

    const rendered = await renderizarImagenesPdfParaVisualizacion(encryptedPdf, candidates);

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        userName: user.name,
        action: "DOCUMENT_VIEWED",
        details: JSON.stringify({
          fileName,
          provider,
          passwordSource: rendered.matched?.label || "Sin contraseña",
          pageCount: rendered.pages.length,
        }),
        status: "SUCCESS",
        workspaceId: workspace.id,
      },
    });

    return NextResponse.json(
      {
        fileName,
        pages: rendered.pages.map(page => ({
          pageNumber: page.pageNumber,
          src: `data:image/png;base64,${page.buffer.toString("base64")}`,
        })),
      },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Error desconocido";
    const errorCode = error instanceof Error && "code" in error ? String(error.code) : undefined;

    console.error("[documents/view] failed", {
      workspaceId: workspace.id,
      fileId,
      error: errorMessage,
      code: errorCode,
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        userName: user.name,
        action: "DOCUMENT_VIEW_FAILED",
        details: JSON.stringify({
          fileId,
          error: errorMessage,
          code: errorCode,
        }),
        status: "FAILURE",
        workspaceId: workspace.id,
      },
    });

    return NextResponse.json(
      { error: errorMessage || "Error al visualizar documento" },
      { status: obtenerEstadoErrorGoogleDrive(error, obtenerEstadoErrorProcesamientoPdf(error)) }
    );
  }
}

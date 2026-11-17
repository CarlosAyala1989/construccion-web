/**
 * Ruta API documents/workspaces: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import { obtenerEspaciosTrabajoAccesibles, obtenerUsuarioActivoSolicitud, puedeUsarDocumentosWeb } from "@/lib/document-access";
import { obtenerProveedorEspacioTrabajo } from "@/lib/document-storage";

// RF-18
export async function GET() {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session?.user?.id || session.user.authorizationRevoked) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const user = await obtenerUsuarioActivoSolicitud(session.user.id, session.user.authorizationVersion);
  if (!user?.isActive || !puedeUsarDocumentosWeb(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const workspaces = await obtenerEspaciosTrabajoAccesibles(user);

  return NextResponse.json(
    workspaces.map(workspace => ({
      id: workspace.id,
      name: workspace.name,
      cloudPath: workspace.cloudPath,
      cloudFolderId: workspace.cloudFolderId,
      provider: obtenerProveedorEspacioTrabajo(workspace),
    }))
  );
}

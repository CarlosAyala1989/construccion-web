/**
 * Ruta API documents/password-options: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import {
  ACCESO_DOCUMENTOS_GLOBAL,
  obtenerEspacioTrabajoAutorizado,
  obtenerOpcionesContrasenaEspacios,
  obtenerUsuarioActivoSolicitud,
  puedeUsarDocumentosWeb,
} from "@/lib/document-access";
import { prisma } from "@/lib/prisma";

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
  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId requerido" }, { status: 400 });
  }

  const workspace = await obtenerEspacioTrabajoAutorizado(user, workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "No tienes acceso a este espacio" }, { status: 403 });
  }

  const options = await obtenerOpcionesContrasenaEspacios([workspace.id]);

  if (user.role === "ADMIN" || user.documentAccessMode === ACCESO_DOCUMENTOS_GLOBAL) {
    return NextResponse.json(options);
  }

  const grants = await prisma.documentPasswordGrant.findMany({
    where: {
      userId: user.id,
      workspaceId: workspace.id,
    },
    select: { credentialKey: true },
  });
  const allowedKeys = new Set(grants.map(grant => grant.credentialKey));

  return NextResponse.json(options.filter(option => allowedKeys.has(option.credentialKey)));
}

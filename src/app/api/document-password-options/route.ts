/**
 * Ruta API document-password-options: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextRequest, NextResponse } from "next/server";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import { obtenerOpcionesContrasenaEspacios } from "@/lib/document-access";

/** Atiende GET de document-password-options y devuelve la respuesta HTTP correspondiente. */
export async function GET(request: NextRequest) {
  const session = await obtenerSesionAdministrador();

  if (!session) return respuestaAdministradorNoAutorizado();

  const { searchParams } = new URL(request.url);
  const workspaceIds = [
    ...searchParams.getAll("workspaceId"),
    ...(searchParams.get("workspaceIds") || "").split(","),
  ].filter(Boolean);

  const options = await obtenerOpcionesContrasenaEspacios(workspaceIds);
  return NextResponse.json(options);
}

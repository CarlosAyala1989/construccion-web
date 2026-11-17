/**
 * Ruta API drive/oauth-config: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextResponse } from "next/server";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import { obtenerCredencialesGoogle } from "@/lib/google-drive";

export const runtime = "nodejs";

/** Atiende GET de drive/oauth-config y devuelve la respuesta HTTP correspondiente. */
export async function GET() {
  const session = await obtenerSesionAdministrador();

  if (!session) return respuestaAdministradorNoAutorizado();

  const credentials = await obtenerCredencialesGoogle();

  return NextResponse.json({
    clientId: credentials.clientId,
    isConfigured: Boolean(credentials.clientId && credentials.clientSecret),
  });
}

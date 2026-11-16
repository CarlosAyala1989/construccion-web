/**
 * Ruta API document-password-options: procesa solicitudes, valida condiciones de acceso y responde al cliente.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";
import { obtenerOpcionesContrasenaEspacios } from "@/lib/document-access";

/** Atiende GET de document-password-options y devuelve la respuesta HTTP correspondiente. */
export async function GET(request: NextRequest) {
  const session = await getServerSession(opcionesAutenticacion);

  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const workspaceIds = [
    ...searchParams.getAll("workspaceId"),
    ...(searchParams.get("workspaceIds") || "").split(","),
  ].filter(Boolean);

  const options = await obtenerOpcionesContrasenaEspacios(workspaceIds);
  return NextResponse.json(options);
}

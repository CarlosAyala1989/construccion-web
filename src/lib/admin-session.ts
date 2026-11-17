/**
 * Utilidades compartidas de admin sesión para servicios de la aplicación documental.
 */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { opcionesAutenticacion } from "@/lib/auth";

/** Obtiene la sesión actual cuando pertenece a una cuenta administradora. */
export async function obtenerSesionAdministrador() {
  const session = await getServerSession(opcionesAutenticacion);
  return session?.user?.role === "ADMIN" && !session.user.authorizationRevoked ? session : null;
}

/** Construye la respuesta uniforme para accesos administrativos rechazados. */
export function respuestaAdministradorNoAutorizado() {
  return NextResponse.json({ error: "No autorizado" }, { status: 403 });
}

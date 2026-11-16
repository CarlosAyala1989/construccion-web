"use client";
/**
 * Proveedor cliente que comparte la sesión de NextAuth con la interfaz.
 */

import { SessionProvider } from "next-auth/react";

/** Limita el contexto de sesión al contenido de la aplicación. */
export function ProveedoresSesion({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}

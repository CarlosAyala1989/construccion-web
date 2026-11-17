/**
 * Proxy de rutas web autenticadas. Revalida contra la base de datos para que
 * un JWT emitido antes de una revocación no conserve acceso de navegación.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { estaAutorizacionRevocada } from "@/lib/session-authorization";

export async function proxy(request: NextRequest) {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const inicio = () => NextResponse.redirect(new URL("/", request.url));

  if (!token?.id) return inicio();

  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: token.id },
      select: {
        isActive: true,
        role: true,
        accessRole: true,
        authorizationVersion: true,
      },
    });

    if (estaAutorizacionRevocada(currentUser, token)) return inicio();

    const isDashboardRoute = request.nextUrl.pathname.startsWith("/dashboard");
    if (isDashboardRoute && currentUser?.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/documents", request.url));
    }

    if (currentUser?.role !== "ADMIN" && currentUser?.accessRole !== "WEB_VIEWER") {
      return inicio();
    }

    return NextResponse.next();
  } catch {
    // Si la autorización vigente no puede comprobarse, el acceso falla cerrado.
    return inicio();
  }
}

export const config = {
  matcher: ["/dashboard/:path*", "/documents/:path*"],
};

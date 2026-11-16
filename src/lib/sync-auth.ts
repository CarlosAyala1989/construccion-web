/** Autenticacion compartida para las rutas consumidas por el cliente de escritorio. */
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const BEARER_EXACTO = /^Bearer ([^\s]+)$/;

/** Exige el secreto opaco configurado solo en el servidor. */
export function autenticarSincronizacion(request: Request): NextResponse | null {
  const expectedToken = process.env.SYNC_API_TOKEN;

  if (!expectedToken || /\s/.test(expectedToken)) {
    return NextResponse.json(
      { error: "Servicio de sincronización no configurado" },
      { status: 503 },
    );
  }

  const match = BEARER_EXACTO.exec(request.headers.get("authorization") ?? "");
  if (!match) {
    return NextResponse.json({ error: "Token de autorización requerido" }, { status: 401 });
  }

  const supplied = Buffer.from(match[1], "utf8");
  const expected = Buffer.from(expectedToken, "utf8");
  const valid = supplied.length === expected.length && timingSafeEqual(supplied, expected);

  return valid
    ? null
    : NextResponse.json({ error: "Token de autorización inválido" }, { status: 401 });
}

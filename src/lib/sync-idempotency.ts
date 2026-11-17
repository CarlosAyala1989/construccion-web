export const MAXIMO_OPERACIONES_SINCRONIZACION = 500;
const MAXIMO_ID_OPERACION = 128;
const PATRON_ID_OPERACION = /^[A-Za-z0-9._:-]+$/;

export type ResultadoIdOperacion =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function interpretarIdOperacion(input: unknown): ResultadoIdOperacion {
  if (typeof input !== "string") {
    return { ok: false, error: "operationId es obligatorio." };
  }
  const value = input.trim();
  if (!value || value.length > MAXIMO_ID_OPERACION || !PATRON_ID_OPERACION.test(value)) {
    return {
      ok: false,
      error: "operationId debe contener entre 1 y 128 caracteres seguros.",
    };
  }
  return { ok: true, value };
}

export function construirIdAuditoriaSincronizacion(
  tipo: "log" | "upload",
  operationId: string,
) {
  return `sync-${tipo}:${operationId}`;
}


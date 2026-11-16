/**
 * Funciones de servicio para usuario creation.
 */
// RF-01

import {
  ROL_ACCESO_ESCANER_ESCRITORIO,
  ROL_ACCESO_VISOR_WEB,
  ACCESO_DOCUMENTOS_GLOBAL,
  ACCESO_DOCUMENTOS_POR_CONTRASENA,
} from "@/lib/document-access";

export const RONDAS_SAL_BCRYPT = 10;
export const LONGITUD_MINIMA_CONTRASENA = 6;
export const ROL_USUARIO_PREDETERMINADO = "EMPLOYEE";
export const ACCION_AUDITORIA_USUARIO_CREADO = "USER_CREATED";
export const ESTADO_AUDITORIA_EXITO = "SUCCESS";

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Datos internos validados para crear una cuenta de usuario. */
export type SolicitudCrearUsuario = {
  name: string;
  email: string;
  password: string;
  accessRole: typeof ROL_ACCESO_VISOR_WEB | typeof ROL_ACCESO_ESCANER_ESCRITORIO;
  workspaceIds: string[];
  documentAccessMode: typeof ACCESO_DOCUMENTOS_GLOBAL | typeof ACCESO_DOCUMENTOS_POR_CONTRASENA;
  passwordGrantKeys: string[];
};

/** Resultado discriminado de interpretar la solicitud de creación. */
type ResultadoInterpretacion =
  | { ok: true; value: SolicitudCrearUsuario }
  | { ok: false; error: string };

/** Comprueba que el valor sea un objeto JSON ordinario. */
function esRegistro(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Normaliza una lista externa de identificadores sin duplicados. */
function interpretarArregloCadenas(
  value: unknown,
  fieldName: string
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: [] };

  if (!Array.isArray(value) || !value.every(item => typeof item === "string" && item.trim().length > 0)) {
    return { ok: false, error: `${fieldName} debe ser una lista de identificadores válidos.` };
  }

  return { ok: true, value: [...new Set(value.map(item => item.trim()))] };
}

/** Valida el contrato externo y produce datos internos seguros. */
export function interpretarSolicitudCrearUsuario(input: unknown): ResultadoInterpretacion {
  if (!esRegistro(input)) {
    return { ok: false, error: "El cuerpo de la solicitud no es válido." };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (!name) return { ok: false, error: "El nombre es obligatorio." };
  if (!PATRON_CORREO.test(email)) return { ok: false, error: "El correo electrónico no es válido." };
  if (password.length < LONGITUD_MINIMA_CONTRASENA) {
    return { ok: false, error: `La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres.` };
  }

  const accessRole = input.accessRole ?? ROL_ACCESO_ESCANER_ESCRITORIO;
  if (accessRole !== ROL_ACCESO_VISOR_WEB && accessRole !== ROL_ACCESO_ESCANER_ESCRITORIO) {
    return { ok: false, error: "El tipo de cuenta no es válido." };
  }

  const documentAccessMode = input.documentAccessMode ?? ACCESO_DOCUMENTOS_POR_CONTRASENA;
  if (documentAccessMode !== ACCESO_DOCUMENTOS_GLOBAL && documentAccessMode !== ACCESO_DOCUMENTOS_POR_CONTRASENA) {
    return { ok: false, error: "El modo de acceso documental no es válido." };
  }

  const workspaceIds = interpretarArregloCadenas(input.workspaceIds, "workspaceIds");
  if (!workspaceIds.ok) return workspaceIds;

  const passwordGrantKeys = interpretarArregloCadenas(input.passwordGrantKeys, "passwordGrantKeys");
  if (!passwordGrantKeys.ok) return passwordGrantKeys;

  return {
    ok: true,
    value: {
      name,
      email,
      password,
      accessRole,
      workspaceIds: workspaceIds.value,
      documentAccessMode,
      passwordGrantKeys: passwordGrantKeys.value,
    },
  };
}

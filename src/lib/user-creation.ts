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
function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/** Normaliza una lista externa de identificadores sin duplicados. */
function interpretarArregloCadenas(
  valor: unknown,
  fieldName: string
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (valor === undefined) return { ok: true, value: [] };

  if (!Array.isArray(valor) || !valor.every(item => typeof item === "string" && item.trim().length > 0)) {
    return { ok: false, error: `${fieldName} debe ser una lista de identificadores válidos.` };
  }

  return { ok: true, value: [...new Set(valor.map(item => item.trim()))] };
}

/** Valida el contrato externo y produce datos internos seguros. */
export function interpretarSolicitudCrearUsuario(entrada: unknown): ResultadoInterpretacion {
  if (!esRegistro(entrada)) {
    return { ok: false, error: "El cuerpo de la solicitud no es válido." };
  }

  const name = typeof entrada.name === "string" ? entrada.name.trim() : "";
  const email = typeof entrada.email === "string" ? entrada.email.trim() : "";
  const password = typeof entrada.password === "string" ? entrada.password : "";

  if (!name) return { ok: false, error: "El nombre es obligatorio." };
  if (!PATRON_CORREO.test(email)) return { ok: false, error: "El correo electrónico no es válido." };
  if (password.length < LONGITUD_MINIMA_CONTRASENA) {
    return { ok: false, error: `La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres.` };
  }

  const accessRole = entrada.accessRole ?? ROL_ACCESO_ESCANER_ESCRITORIO;
  if (accessRole !== ROL_ACCESO_VISOR_WEB && accessRole !== ROL_ACCESO_ESCANER_ESCRITORIO) {
    return { ok: false, error: "El tipo de cuenta no es válido." };
  }

  const documentAccessMode = entrada.documentAccessMode ?? ACCESO_DOCUMENTOS_POR_CONTRASENA;
  if (documentAccessMode !== ACCESO_DOCUMENTOS_GLOBAL && documentAccessMode !== ACCESO_DOCUMENTOS_POR_CONTRASENA) {
    return { ok: false, error: "El modo de acceso documental no es válido." };
  }

  const workspaceIds = interpretarArregloCadenas(entrada.workspaceIds, "workspaceIds");
  if (!workspaceIds.ok) return workspaceIds;

  const passwordGrantKeys = interpretarArregloCadenas(entrada.passwordGrantKeys, "passwordGrantKeys");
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

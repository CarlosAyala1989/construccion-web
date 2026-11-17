/** Validadores estrictos para los contratos JSON de las rutas administrativas. */

import {
  ACCESO_DOCUMENTOS_GLOBAL,
  ACCESO_DOCUMENTOS_POR_CONTRASENA,
  ROL_ACCESO_ESCANER_ESCRITORIO,
  ROL_ACCESO_VISOR_WEB,
} from "@/lib/document-access";

type Resultado<T> = { ok: true; value: T } | { ok: false; error: string };

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATRON_IDENTIFICADOR = /^[A-Za-z0-9:._-]+$/;
const PATRON_SIN_CONTROLES = /^[^\u0000-\u001f\u007f]+$/;

function esRegistro(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validarClaves(input: Record<string, unknown>, allowed: readonly string[], required: readonly string[] = []) {
  const unknown = Object.keys(input).find(key => !allowed.includes(key));
  if (unknown) return `El campo "${unknown}" no est\u00e1 permitido.`;
  const missing = required.find(key => !Object.prototype.hasOwnProperty.call(input, key));
  return missing ? `El campo "${missing}" es obligatorio.` : null;
}

function listaIdentificadores(value: unknown, fieldName: string): Resultado<string[]> {
  if (!Array.isArray(value) || !value.every(item =>
    typeof item === "string" && item.trim().length > 0 && item.length <= 191 && PATRON_IDENTIFICADOR.test(item.trim())
  )) {
    return { ok: false, error: `${fieldName} debe ser una lista de identificadores v\u00e1lidos.` };
  }
  const normalized = value.map(item => item.trim());
  if (new Set(normalized).size !== normalized.length) {
    return { ok: false, error: `${fieldName} no puede contener duplicados.` };
  }
  return { ok: true, value: normalized };
}

export type ActualizacionConfiguracion = {
  compressionEnabled?: boolean;
  compressionThresholdMb?: number;
  deleteLocalAfterUpload?: boolean;
  cloudProvider?: "MANUAL" | "GOOGLE_DRIVE";
  cloudCredentials?: string | null;
};

export function interpretarActualizacionConfiguracion(input: unknown): Resultado<ActualizacionConfiguracion> {
  if (!esRegistro(input)) return { ok: false, error: "El cuerpo de la solicitud no es v\u00e1lido." };
  const allowed = ["compressionEnabled", "compressionThresholdMb", "deleteLocalAfterUpload", "cloudProvider", "cloudCredentials"];
  const keyError = validarClaves(input, allowed);
  if (keyError) return { ok: false, error: keyError };
  if (Object.keys(input).length === 0) return { ok: false, error: "Debe proporcionar al menos un campo para actualizar." };
  if (input.compressionEnabled !== undefined && typeof input.compressionEnabled !== "boolean") {
    return { ok: false, error: "compressionEnabled debe ser booleano." };
  }
  if (input.compressionThresholdMb !== undefined &&
      (!Number.isInteger(input.compressionThresholdMb) || (input.compressionThresholdMb as number) < 1 || (input.compressionThresholdMb as number) > 100)) {
    return { ok: false, error: "compressionThresholdMb debe ser un entero entre 1 y 100." };
  }
  if (input.deleteLocalAfterUpload !== undefined && typeof input.deleteLocalAfterUpload !== "boolean") {
    return { ok: false, error: "deleteLocalAfterUpload debe ser booleano." };
  }
  if (input.cloudProvider === "DROPBOX") {
    return { ok: false, error: "Dropbox no est\u00e1 disponible en esta versi\u00f3n." };
  }
  if (input.cloudProvider !== undefined && !["MANUAL", "GOOGLE_DRIVE"].includes(input.cloudProvider as string)) {
    return { ok: false, error: "cloudProvider no es v\u00e1lido." };
  }
  if (input.cloudCredentials !== undefined && input.cloudCredentials !== null &&
      (typeof input.cloudCredentials !== "string" || input.cloudCredentials.length > 65_535)) {
    return { ok: false, error: "cloudCredentials debe ser texto o null y no exceder 65535 caracteres." };
  }
  return { ok: true, value: input as ActualizacionConfiguracion };
}

/** Valida destinos nuevos sin impedir que los registros heredados puedan consultarse. */
export function interpretarRutaDestinoDisponible(input: unknown): Resultado<string> {
  if (typeof input !== "string" || !input.trim()) {
    return { ok: false, error: "La ruta de destino es obligatoria." };
  }

  const cloudPath = input.trim();
  if (/^dropbox(?:\s*:|\s*$)/i.test(cloudPath)) {
    return { ok: false, error: "Dropbox no est\u00e1 disponible para nuevos espacios de trabajo en esta versi\u00f3n." };
  }

  return { ok: true, value: cloudPath };
}

export type NuevaPolitica = {
  type: "SEMANTIC" | "VISUAL";
  target: string;
  password: string;
  priority: number;
  workspaceId: string | null;
};

export function interpretarNuevaPolitica(input: unknown): Resultado<NuevaPolitica> {
  if (!esRegistro(input)) return { ok: false, error: "El cuerpo de la solicitud no es v\u00e1lido." };
  const keyError = validarClaves(input, ["type", "target", "password", "priority", "workspaceId"], ["type", "target", "password"]);
  if (keyError) return { ok: false, error: keyError };
  if (input.type !== "SEMANTIC" && input.type !== "VISUAL") return { ok: false, error: "El tipo de pol\u00edtica no es v\u00e1lido." };
  const target = typeof input.target === "string" ? input.target.trim() : "";
  if (!target || target.length > 500 || !PATRON_SIN_CONTROLES.test(target)) {
    return { ok: false, error: "target es obligatorio, no admite controles y no puede exceder 500 caracteres." };
  }
  if (typeof input.password !== "string" || input.password.length < 6 || input.password.length > 256) {
    return { ok: false, error: "password debe tener entre 6 y 256 caracteres." };
  }
  const priority = input.priority ?? 0;
  if (!Number.isInteger(priority) || (priority as number) < -10_000 || (priority as number) > 10_000) {
    return { ok: false, error: "priority debe ser un entero entre -10000 y 10000." };
  }
  const workspaceId = input.workspaceId ?? null;
  if (workspaceId !== null && (typeof workspaceId !== "string" || !workspaceId.trim() || workspaceId.length > 191 || !PATRON_IDENTIFICADOR.test(workspaceId.trim()))) {
    return { ok: false, error: "workspaceId debe ser un identificador v\u00e1lido o null." };
  }
  return { ok: true, value: { type: input.type, target, password: input.password, priority: priority as number, workspaceId: workspaceId === null ? null : workspaceId.trim() } };
}

export type NuevaNomenclatura = { fieldName: string; fieldOrder: number; isRequired: boolean; separator: string };

export function interpretarNuevaNomenclatura(input: unknown): Resultado<NuevaNomenclatura> {
  if (!esRegistro(input)) return { ok: false, error: "El cuerpo de la solicitud no es v\u00e1lido." };
  const keyError = validarClaves(input, ["fieldName", "fieldOrder", "isRequired", "separator"], ["fieldName"]);
  if (keyError) return { ok: false, error: keyError };
  const fieldName = typeof input.fieldName === "string" ? input.fieldName.trim() : "";
  if (!fieldName || fieldName.length > 100 || !PATRON_SIN_CONTROLES.test(fieldName)) {
    return { ok: false, error: "fieldName es obligatorio, no admite controles y no puede exceder 100 caracteres." };
  }
  const fieldOrder = input.fieldOrder ?? 0;
  if (!Number.isInteger(fieldOrder) || (fieldOrder as number) < 0 || (fieldOrder as number) > 10_000) {
    return { ok: false, error: "fieldOrder debe ser un entero entre 0 y 10000." };
  }
  const isRequired = input.isRequired ?? true;
  if (typeof isRequired !== "boolean") return { ok: false, error: "isRequired debe ser booleano." };
  const separator = input.separator ?? "_";
  if (typeof separator !== "string" || !/^[_.-]{1,3}$/.test(separator)) {
    return { ok: false, error: "separator debe contener entre 1 y 3 caracteres permitidos: _, - o ." };
  }
  return { ok: true, value: { fieldName, fieldOrder: fieldOrder as number, isRequired, separator } };
}

export type ActualizacionUsuario = {
  name?: string;
  email?: string;
  role?: "ADMIN" | "EMPLOYEE";
  accessRole?: typeof ROL_ACCESO_VISOR_WEB | typeof ROL_ACCESO_ESCANER_ESCRITORIO;
  workspaceIds?: string[];
  documentAccessMode?: typeof ACCESO_DOCUMENTOS_GLOBAL | typeof ACCESO_DOCUMENTOS_POR_CONTRASENA;
  passwordGrantKeys?: string[];
};

export function interpretarActualizacionUsuario(input: unknown): Resultado<ActualizacionUsuario> {
  if (!esRegistro(input)) return { ok: false, error: "El cuerpo de la solicitud no es v\u00e1lido." };
  const allowed = ["name", "email", "role", "accessRole", "workspaceIds", "documentAccessMode", "passwordGrantKeys"];
  const keyError = validarClaves(input, allowed);
  if (keyError) return { ok: false, error: keyError };
  if (Object.keys(input).length === 0) return { ok: false, error: "Debe proporcionar al menos un campo para actualizar." };
  const value: ActualizacionUsuario = {};
  if (input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 200 || !PATRON_SIN_CONTROLES.test(input.name.trim())) {
      return { ok: false, error: "El nombre no es v\u00e1lido." };
    }
    value.name = input.name.trim();
  }
  if (input.email !== undefined) {
    const email = typeof input.email === "string" ? input.email.trim() : "";
    if (!PATRON_CORREO.test(email) || email.length > 320) return { ok: false, error: "El correo electr\u00f3nico no es v\u00e1lido." };
    value.email = email;
  }
  if (input.role !== undefined) {
    if (input.role !== "ADMIN" && input.role !== "EMPLOYEE") return { ok: false, error: "El rol no es v\u00e1lido." };
    value.role = input.role;
  }
  if (input.accessRole !== undefined) {
    if (input.accessRole !== ROL_ACCESO_VISOR_WEB && input.accessRole !== ROL_ACCESO_ESCANER_ESCRITORIO) return { ok: false, error: "El tipo de acceso no es v\u00e1lido." };
    value.accessRole = input.accessRole;
  }
  if (input.documentAccessMode !== undefined) {
    if (input.documentAccessMode !== ACCESO_DOCUMENTOS_GLOBAL && input.documentAccessMode !== ACCESO_DOCUMENTOS_POR_CONTRASENA) return { ok: false, error: "El modo de acceso documental no es v\u00e1lido." };
    value.documentAccessMode = input.documentAccessMode;
  }
  if (input.workspaceIds !== undefined) {
    const parsed = listaIdentificadores(input.workspaceIds, "workspaceIds");
    if (!parsed.ok) return parsed;
    value.workspaceIds = parsed.value;
  }
  if (input.passwordGrantKeys !== undefined) {
    const parsed = listaIdentificadores(input.passwordGrantKeys, "passwordGrantKeys");
    if (!parsed.ok) return parsed;
    value.passwordGrantKeys = parsed.value;
  }
  return { ok: true, value };
}

export const LIMITE_MAXIMO_BITACORA = 100;

export function interpretarPaginacionBitacora(pageValue: string | null, limitValue: string | null): Resultado<{ page: number; limit: number }> {
  const pageText = pageValue ?? "1";
  const limitText = limitValue ?? "50";
  if (!/^[1-9]\d*$/.test(pageText)) return { ok: false, error: "page debe ser un entero positivo." };
  if (!/^[1-9]\d*$/.test(limitText)) return { ok: false, error: "limit debe ser un entero positivo." };

  const page = Number(pageText);
  const limit = Number(limitText);
  if (!Number.isSafeInteger(page)) return { ok: false, error: "page excede el rango permitido." };
  if (!Number.isSafeInteger(limit) || limit > LIMITE_MAXIMO_BITACORA) {
    return { ok: false, error: `limit debe estar entre 1 y ${LIMITE_MAXIMO_BITACORA}.` };
  }
  return { ok: true, value: { page, limit } };
}

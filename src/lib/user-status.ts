/**
 * Funciones de servicio para usuario estado.
 */
// RF-02

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const AUDIT_ACTION_USER_DEACTIVATED = "USER_DEACTIVATED";
export const AUDIT_ACTION_USER_REACTIVATED = "USER_REACTIVATED";
export const AUDIT_STATUS_SUCCESS = "SUCCESS";
export const PROTECTED_ADMIN_ROLE = "ADMIN";

export const ACCOUNT_STATUS_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
} satisfies Prisma.UserSelect;

/** Define los datos de cuenta estado usuario. */
export type UsuarioEstadoCuenta = Prisma.UserGetPayload<{
  select: typeof ACCOUNT_STATUS_USER_SELECT;
}>;

/** Define los datos de cuenta estado payload. */
export type SolicitudEstadoCuenta = {
  isActive: boolean;
};

/** Define los datos de cuenta estado change result. */
export type ResultadoCambioEstadoCuenta = {
  user: UsuarioEstadoCuenta;
  changed: boolean;
  message: string;
};

/** Define los datos de parse cuenta estado result. */
type ResultadoInterpretacionEstadoCuenta =
  | { ok: true; value: SolicitudEstadoCuenta }
  | { ok: false; error: string };

/** Define los datos de change cuenta estado input. */
type EntradaCambioEstadoCuenta = {
  actorUserId: string;
  actorUserName: string | null | undefined;
  targetUserId: string;
  requestedIsActive: boolean;
};

export class ErrorEstadoCuenta extends Error {
  constructor(message: string, public readonly httpStatus: number) {
    super(message);
    this.name = "ErrorEstadoCuenta";
  }
}

/** Comprueba record en usuario estado. */
function esRegistro(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Interpreta cuenta estado payload en usuario estado. */
export function interpretarSolicitudEstadoCuenta(input: unknown): ResultadoInterpretacionEstadoCuenta {
  if (!esRegistro(input)) {
    return { ok: false, error: "El cuerpo de la solicitud no es válido." };
  }

  const unexpectedFields = Object.keys(input).filter(field => field !== "isActive");
  if (unexpectedFields.length > 0) {
    return { ok: false, error: "La actualización de estado solo admite el campo isActive." };
  }

  if (typeof input.isActive !== "boolean") {
    return { ok: false, error: "isActive debe ser un valor booleano." };
  }

  return { ok: true, value: { isActive: input.isActive } };
}

/**
 * Aplica una transición lógica de estado y registra su auditoría en la misma transacción.
 * El registro del modelo User nunca se elimina, para conservar su identidad en la trazabilidad histórica.
 */
export async function cambiarEstadoCuentaUsuario({
  actorUserId,
  actorUserName,
  targetUserId,
  requestedIsActive,
}: EntradaCambioEstadoCuenta): Promise<ResultadoCambioEstadoCuenta> {
  if (!targetUserId.trim()) {
    throw new ErrorEstadoCuenta("El identificador del usuario es obligatorio.", 400);
  }

  return prisma.$transaction(async transaction => {
    const targetUser = await transaction.user.findUnique({
      where: { id: targetUserId },
      select: ACCOUNT_STATUS_USER_SELECT,
    });

    if (!targetUser) {
      throw new ErrorEstadoCuenta("El usuario no existe.", 404);
    }

    if (targetUser.role === PROTECTED_ADMIN_ROLE) {
      throw new ErrorEstadoCuenta(
        "Las cuentas administradoras no pueden cambiar de estado desde este flujo.",
        400
      );
    }

    if (targetUser.isActive === requestedIsActive) {
      return {
        user: targetUser,
        changed: false,
        message: obtenerMensajeEstadoCuenta(targetUser, false),
      };
    }

    const updatedUser = await transaction.user.update({
      where: { id: targetUserId },
      data: { isActive: requestedIsActive },
      select: ACCOUNT_STATUS_USER_SELECT,
    });

    await transaction.auditLog.create({
      data: {
        userId: actorUserId,
        userName: actorUserName || "Admin",
        action: obtenerAccionAuditoriaEstadoCuenta(updatedUser.isActive),
        details: obtenerDetalleAuditoriaEstadoCuenta(updatedUser),
        status: AUDIT_STATUS_SUCCESS,
      },
    });

    return {
      user: updatedUser,
      changed: true,
      message: obtenerMensajeEstadoCuenta(updatedUser, true),
    };
  });
}

/** Obtiene cuenta estado audit action en usuario estado. */
export function obtenerAccionAuditoriaEstadoCuenta(isActive: boolean) {
  return isActive ? AUDIT_ACTION_USER_REACTIVATED : AUDIT_ACTION_USER_DEACTIVATED;
}

/** Obtiene cuenta estado message en usuario estado. */
export function obtenerMensajeEstadoCuenta(user: UsuarioEstadoCuenta, changed: boolean) {
  const state = user.isActive ? "reactivada" : "desactivada";
  return changed
    ? `La cuenta de ${user.name} fue ${state} correctamente.`
    : `La cuenta de ${user.name} ya se encontraba ${state}.`;
}

/** Obtiene cuenta estado audit details en usuario estado. */
export function obtenerDetalleAuditoriaEstadoCuenta(user: UsuarioEstadoCuenta) {
  const state = user.isActive ? "reactivado" : "dado de baja (Soft Delete)";
  return `Usuario ${user.name} (${user.email}) [ID: ${user.id}] ${state}. Identidad preservada para trazabilidad histórica.`;
}

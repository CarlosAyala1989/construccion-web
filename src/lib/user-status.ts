/**
 * Funciones de servicio para usuario estado.
 */
// RF-02

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const ACCION_AUDITORIA_USUARIO_DESACTIVADO = "USER_DEACTIVATED";
export const ACCION_AUDITORIA_USUARIO_REACTIVADO = "USER_REACTIVATED";
export const ESTADO_AUDITORIA_EXITO = "SUCCESS";
export const ROL_ADMINISTRADOR_PROTEGIDO = "ADMIN";

export const SELECCION_USUARIO_ESTADO_CUENTA = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
} satisfies Prisma.UserSelect;

/** Define los datos de cuenta estado usuario. */
export type UsuarioEstadoCuenta = Prisma.UserGetPayload<{
  select: typeof SELECCION_USUARIO_ESTADO_CUENTA;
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
function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/** Interpreta cuenta estado payload en usuario estado. */
export function interpretarSolicitudEstadoCuenta(entrada: unknown): ResultadoInterpretacionEstadoCuenta {
  if (!esRegistro(entrada)) {
    return { ok: false, error: "El cuerpo de la solicitud no es válido." };
  }

  const unexpectedFields = Object.keys(entrada).filter(field => field !== "isActive");
  if (unexpectedFields.length > 0) {
    return { ok: false, error: "La actualización de estado solo admite el campo isActive." };
  }

  if (typeof entrada.isActive !== "boolean") {
    return { ok: false, error: "isActive debe ser un valor booleano." };
  }

  return { ok: true, value: { isActive: entrada.isActive } };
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
      select: SELECCION_USUARIO_ESTADO_CUENTA,
    });

    if (!targetUser) {
      throw new ErrorEstadoCuenta("El usuario no existe.", 404);
    }

    if (targetUser.role === ROL_ADMINISTRADOR_PROTEGIDO) {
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
      data: {
        isActive: requestedIsActive,
        authorizationVersion: { increment: 1 },
      },
      select: SELECCION_USUARIO_ESTADO_CUENTA,
    });

    await transaction.auditLog.create({
      data: {
        userId: actorUserId,
        userName: actorUserName || "Admin",
        action: obtenerAccionAuditoriaEstadoCuenta(updatedUser.isActive),
        details: obtenerDetalleAuditoriaEstadoCuenta(updatedUser),
        status: ESTADO_AUDITORIA_EXITO,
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
  return isActive ? ACCION_AUDITORIA_USUARIO_REACTIVADO : ACCION_AUDITORIA_USUARIO_DESACTIVADO;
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

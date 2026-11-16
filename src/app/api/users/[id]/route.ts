/**
 * API users/[id]: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import {
  ROL_ACCESO_ESCANER_ESCRITORIO,
  ROL_ACCESO_VISOR_WEB,
  ACCESO_DOCUMENTOS_GLOBAL,
  ACCESO_DOCUMENTOS_POR_CONTRASENA,
  reemplazarPermisosContrasenaUsuario,
} from "@/lib/document-access";
import {
  ErrorEstadoCuenta,
  cambiarEstadoCuentaUsuario,
  interpretarSolicitudEstadoCuenta,
} from "@/lib/user-status";

/** Contrato de datos para SolicitudActualizacionUsuario en esta ruta. */
type SolicitudActualizacionUsuario = {
  isActive?: boolean;
  name?: string;
  email?: string;
  role?: string;
  accessRole?: string;
  workspaceIds?: string[];
  documentAccessMode?: string;
  passwordGrantKeys?: string[];
};

/** Resuelve la petición HTTP PATCH de users/[id] y devuelve el resultado o error correspondiente. */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await obtenerSesionAdministrador();
  if (!session) return respuestaAdministradorNoAutorizado();

  const { id: userId } = await props.params;

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json({ error: "El cuerpo JSON de la solicitud no es válido." }, { status: 400 });
  }

  if (typeof requestBody !== "object" || requestBody === null || Array.isArray(requestBody)) {
    return NextResponse.json({ error: "El cuerpo de la solicitud no es válido." }, { status: 400 });
  }

  const data = requestBody as SolicitudActualizacionUsuario;

  try {
    if (Object.prototype.hasOwnProperty.call(data, "isActive")) {
      const parsedStatus = interpretarSolicitudEstadoCuenta(data);
      if (!parsedStatus.ok) {
        return NextResponse.json({ error: parsedStatus.error }, { status: 400 });
      }

      const statusResult = await cambiarEstadoCuentaUsuario({
        actorUserId: session.user.id,
        actorUserName: session.user.name,
        targetUserId: userId,
        requestedIsActive: parsedStatus.value.isActive,
      });

      return NextResponse.json(statusResult);
    }

    const {
      name,
      email,
      role,
      accessRole,
      workspaceIds,
      documentAccessMode,
      passwordGrantKeys,
    } = data;

    const userUpdateData: Prisma.UserUpdateInput = {};
    if (name !== undefined) userUpdateData.name = name;
    if (email !== undefined) userUpdateData.email = email;
    if (role !== undefined) userUpdateData.role = role;
    if (accessRole !== undefined) {
      userUpdateData.accessRole =
        accessRole === ROL_ACCESO_VISOR_WEB ? ROL_ACCESO_VISOR_WEB : ROL_ACCESO_ESCANER_ESCRITORIO;
    }
    if (documentAccessMode !== undefined) {
      userUpdateData.documentAccessMode =
        documentAccessMode === ACCESO_DOCUMENTOS_GLOBAL ? ACCESO_DOCUMENTOS_GLOBAL : ACCESO_DOCUMENTOS_POR_CONTRASENA;
    }
    if (workspaceIds !== undefined) {
      userUpdateData.workspaces = {
        set: workspaceIds.map(workspaceId => ({ id: workspaceId })),
      };
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: userUpdateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        accessRole: true,
        documentAccessMode: true,
        twoFactorEnabled: true,
        twoFactorConfirmedAt: true,
        workspaces: true,
        documentPasswordGrants: true,
      },
    });

    const shouldUpdatePasswordGrants =
      accessRole !== undefined ||
      documentAccessMode !== undefined ||
      passwordGrantKeys !== undefined ||
      workspaceIds !== undefined;

    if (shouldUpdatePasswordGrants) {
      const nextWorkspaceIds = workspaceIds ?? updatedUser.workspaces.map(workspace => workspace.id);
      const nextAccessRole = updatedUser.accessRole;
      const nextAccessMode = updatedUser.documentAccessMode;

      if (nextAccessRole !== ROL_ACCESO_VISOR_WEB || nextAccessMode === ACCESO_DOCUMENTOS_GLOBAL) {
        await reemplazarPermisosContrasenaUsuario(userId, nextWorkspaceIds, []);
      } else if (passwordGrantKeys !== undefined) {
        await reemplazarPermisosContrasenaUsuario(userId, nextWorkspaceIds, passwordGrantKeys);
      } else if (workspaceIds !== undefined) {
        const existingGrantKeys = updatedUser.documentPasswordGrants
          .filter(grant => nextWorkspaceIds.includes(grant.workspaceId))
          .map(grant => grant.credentialKey);
        await reemplazarPermisosContrasenaUsuario(userId, nextWorkspaceIds, existingGrantKeys);
      }
    }

    const userWithGrants = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        accessRole: true,
        documentAccessMode: true,
        twoFactorEnabled: true,
        twoFactorConfirmedAt: true,
        workspaces: true,
        documentPasswordGrants: true,
      },
    });

    return NextResponse.json(userWithGrants || updatedUser);
  } catch (error) {
    if (error instanceof ErrorEstadoCuenta) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus });
    }

    console.error("Error al actualizar el usuario", {
      actorUserId: session.user.id,
      targetUserId: userId,
      error,
    });

    return NextResponse.json({ error: "Error al actualizar el usuario" }, { status: 500 });
  }
}

/**
 * API users/[id]: procesa las peticiones y valida datos y permisos antes de responder.
 */
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import {
  ROL_ACCESO_VISOR_WEB,
  ACCESO_DOCUMENTOS_GLOBAL,
  obtenerOpcionesContrasenaEspacios,
  reemplazarPermisosContrasenaUsuario,
} from "@/lib/document-access";
import { interpretarActualizacionUsuario } from "@/lib/request-validation";
import { sanitizarUsuarioAdministrativo } from "@/lib/admin-public-data";
import {
  ErrorEstadoCuenta,
  cambiarEstadoCuentaUsuario,
  interpretarSolicitudEstadoCuenta,
} from "@/lib/user-status";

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

  try {
    if (Object.prototype.hasOwnProperty.call(requestBody, "isActive")) {
      const parsedStatus = interpretarSolicitudEstadoCuenta(requestBody);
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

    const parsedPayload = interpretarActualizacionUsuario(requestBody);
    if (!parsedPayload.ok) {
      return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
    }
    const data = parsedPayload.value;

    const {
      name,
      email,
      role,
      accessRole,
      workspaceIds,
      documentAccessMode,
      passwordGrantKeys,
    } = data;

    let validatedWorkspaceIds = workspaceIds;
    if (workspaceIds !== undefined) {
      const existingWorkspaces = await prisma.workspace.count({ where: { id: { in: workspaceIds } } });
      if (existingWorkspaces !== workspaceIds.length) {
        return NextResponse.json({ error: "Uno o m\u00e1s espacios de trabajo no existen." }, { status: 400 });
      }
    } else if (passwordGrantKeys !== undefined) {
      const currentUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { workspaces: { select: { id: true } } },
      });
      if (!currentUser) return NextResponse.json({ error: "El usuario no existe." }, { status: 404 });
      validatedWorkspaceIds = currentUser.workspaces.map(workspace => workspace.id);
    }

    if (passwordGrantKeys !== undefined) {
      const validOptions = await obtenerOpcionesContrasenaEspacios(validatedWorkspaceIds ?? []);
      const validKeys = new Set(validOptions.map(option => option.credentialKey));
      if (passwordGrantKeys.some(key => !validKeys.has(key))) {
        return NextResponse.json({ error: "Uno o m\u00e1s permisos de contrase\u00f1a no son v\u00e1lidos." }, { status: 400 });
      }
    }

    const userUpdateData: Prisma.UserUpdateInput = {};
    userUpdateData.authorizationVersion = { increment: 1 };
    if (name !== undefined) userUpdateData.name = name;
    if (email !== undefined) userUpdateData.email = email;
    if (role !== undefined) userUpdateData.role = role;
    if (accessRole !== undefined) userUpdateData.accessRole = accessRole;
    if (documentAccessMode !== undefined) userUpdateData.documentAccessMode = documentAccessMode;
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

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Administrador",
        action: "USER_ACCESS_UPDATED",
        details: JSON.stringify({
          targetUserId: userId,
          changedFields: Object.keys(data).sort(),
        }),
        status: "SUCCESS",
      },
    });

    return NextResponse.json(sanitizarUsuarioAdministrativo(userWithGrants || updatedUser));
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

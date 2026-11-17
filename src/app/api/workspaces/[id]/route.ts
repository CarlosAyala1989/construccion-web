/**
 * Controlador de workspaces/[id]: valida la petición y devuelve su resultado HTTP.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAdministrador, respuestaAdministradorNoAutorizado } from "@/lib/admin-session";
import { ROL_ACCESO_VISOR_WEB, ACCESO_DOCUMENTOS_POR_CONTRASENA, crearClaveCredencialPredeterminada } from "@/lib/document-access";
import { obtenerTokenAccesoDrive, obtenerEstadoErrorGoogleDrive } from "@/lib/google-drive";
import { sanitizarEspacioAdministrativo } from "@/lib/admin-public-data";
import { cifrarCampoSecreto } from "@/lib/mysql-secrets";

/** Procesa PATCH para workspaces/[id] y produce la respuesta HTTP. */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await obtenerSesionAdministrador();
  
  if (!session) return respuestaAdministradorNoAutorizado();

  try {
    const params = await props.params;
    const { id } = params;
    const data = await request.json();
    const existingWorkspace = await prisma.workspace.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        users: { select: { id: true } },
      },
    });

    if (!existingWorkspace) {
      return NextResponse.json({ error: "Espacio de trabajo no encontrado" }, { status: 404 });
    }

    const { userIds } = data; // Arreglo de identificadores de usuario que se asignarán.

    if (!Array.isArray(userIds)) {
      const hasDriveUpdate = "cloudPath" in data || "cloudFolderId" in data || "cloudRefreshToken" in data;

      if (!hasDriveUpdate) {
        return NextResponse.json({ error: "Datos de actualización requeridos" }, { status: 400 });
      }

      const cloudPath = String(data.cloudPath || "").trim();
      const cloudFolderId = String(data.cloudFolderId || "").trim();
      const cloudRefreshToken = String(data.cloudRefreshToken || "").trim();

      if (!cloudPath.startsWith("Google Drive:") && !cloudPath.startsWith("Drive:")) {
        return NextResponse.json({ error: "Solo se puede reconectar un destino de Google Drive" }, { status: 400 });
      }

      if (!cloudFolderId || !cloudRefreshToken) {
        return NextResponse.json({ error: "Carpeta y refresh token de Google Drive requeridos" }, { status: 400 });
      }

      await obtenerTokenAccesoDrive(cloudRefreshToken);

      const updatedWorkspace = await prisma.workspace.update({
        where: { id },
        data: {
          cloudPath,
          cloudFolderId,
          cloudRefreshToken: cifrarCampoSecreto("Workspace", "cloudRefreshToken", id, cloudRefreshToken),
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          userName: session.user.name || "Admin",
          action: "WORKSPACE_DRIVE_RECONNECTED",
          details: `Google Drive reconectado para espacio ${updatedWorkspace.name}: ${cloudPath}`,
          status: "SUCCESS",
          workspaceId: id,
        }
      });

      return NextResponse.json(sanitizarEspacioAdministrativo(updatedWorkspace));
    }

    const previousUserIds = new Set(existingWorkspace.users.map(user => user.id));
    const nextUserIds = new Set(userIds);
    const usersWithChangedAssignment = [
      ...existingWorkspace.users.map(user => user.id).filter(userId => !nextUserIds.has(userId)),
      ...userIds.filter((userId: string) => !previousUserIds.has(userId)),
    ];

    // La asignación y su revocación deben confirmarse juntas: nunca se publica
    // un permiso nuevo mientras el JWT anterior conserva una versión válida.
    const updatedWorkspace = await prisma.$transaction(async transaction => {
      const workspace = await transaction.workspace.update({
        where: { id },
        data: {
          users: {
            set: userIds.map((userId: string) => ({ id: userId })),
          },
        },
        include: {
          users: {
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
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      });

      if (usersWithChangedAssignment.length > 0) {
        await transaction.user.updateMany({
          where: { id: { in: usersWithChangedAssignment } },
          data: { authorizationVersion: { increment: 1 } },
        });
      }

      return workspace;
    });

    await prisma.documentPasswordGrant.deleteMany({
      where: {
        workspaceId: id,
        userId: { notIn: userIds },
      },
    });

    const scopedUsers = await prisma.user.findMany({
      where: {
        id: { in: userIds },
        accessRole: ROL_ACCESO_VISOR_WEB,
        documentAccessMode: ACCESO_DOCUMENTOS_POR_CONTRASENA,
      },
      include: {
        documentPasswordGrants: {
          where: { workspaceId: id },
        },
      },
    });

    await Promise.all(
      scopedUsers
        .filter(user => user.documentPasswordGrants.length === 0)
        .map(user =>
          prisma.documentPasswordGrant.create({
            data: {
              userId: user.id,
              workspaceId: id,
              credentialKey: crearClaveCredencialPredeterminada(id),
              sourceType: "DEFAULT",
              label: `Predeterminada de ${updatedWorkspace.name}`,
            },
          })
        )
    );

    // Registra el cambio de permisos en la bitácora de auditoría.
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        userName: session.user.name || "Admin",
        action: "WORKSPACE_USERS_UPDATED",
        details: `Usuarios asignados a espacio ${updatedWorkspace.name}: ${userIds.length} usuario(s)`,
        status: "SUCCESS",
        workspaceId: id,
      }
    });

    return NextResponse.json(sanitizarEspacioAdministrativo(updatedWorkspace));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al actualizar el espacio de trabajo" },
      { status: obtenerEstadoErrorGoogleDrive(error) }
    );
  }
}

/**
 * Utilidades compartidas de documento acceso para servicios de la aplicación documental.
 */
import { prisma } from "@/lib/prisma";
import type { DocumentPasswordGrant, SecurityPolicy, User, Workspace } from "@prisma/client";
import { descifrarCampoSecreto } from "@/lib/mysql-secrets";

export const ACCESO_DOCUMENTOS_GLOBAL = "GLOBAL";
export const ACCESO_DOCUMENTOS_POR_CONTRASENA = "PASSWORD_SCOPED";
export const ROL_ACCESO_VISOR_WEB = "WEB_VIEWER";
export const ROL_ACCESO_ESCANER_ESCRITORIO = "DESKTOP_SCANNER";

/** Describe los campos y tipos de solicitud usuario. */
type UsuarioSolicitud = Pick<User, "id" | "name" | "email" | "role" | "isActive" | "accessRole" | "documentAccessMode" | "authorizationVersion">;

/** Describe los campos y tipos de contraseña credential option. */
export type OpcionCredencialContrasena = {
  credentialKey: string;
  workspaceId: string;
  workspaceName: string;
  sourceType: "DEFAULT" | "POLICY";
  label: string;
  securityPolicyId: string | null;
  policyType: string | null;
  priority: number;
};

/** Describe los campos y tipos de candidate contraseña. */
export type ContrasenaCandidata = {
  password: string;
  sourceType: "DEFAULT" | "POLICY";
  label: string;
  policyId: string | null;
  policyType: string | null;
  priority: number;
};

/** Gestiona credential key dentro de documento acceso. */
export function crearClaveCredencialPredeterminada(workspaceId: string) {
  return `DEFAULT:${workspaceId}`;
}

/** Gestiona credential key dentro de documento acceso. */
export function crearClaveCredencialPolitica(workspaceId: string, policyId: string) {
  return `POLICY:${workspaceId}:${policyId}`;
}

/** Obtiene active solicitud usuario dentro de documento acceso. */
export async function obtenerUsuarioActivoSolicitud(
  userId: string,
  authorizationVersion: unknown,
): Promise<UsuarioSolicitud | null> {
  // Los JWT emitidos antes de F11 no contienen versión. Nunca se debe
  // degradar esa ausencia a una consulta solo por id porque reabriría acceso.
  if (!Number.isSafeInteger(authorizationVersion)) return null;

  return prisma.user.findUnique({
    where: {
      id: userId,
      isActive: true,
      authorizationVersion: authorizationVersion as number,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      accessRole: true,
      documentAccessMode: true,
      authorizationVersion: true,
    },
  });
}

// RF-18
export function puedeUsarDocumentosWeb(user: UsuarioSolicitud) {
  return user.role === "ADMIN" || user.accessRole === ROL_ACCESO_VISOR_WEB;
}

// RF-18
export async function obtenerEspaciosTrabajoAccesibles(user: UsuarioSolicitud) {
  if (user.role === "ADMIN") {
    return prisma.workspace.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        cloudPath: true,
        cloudFolderId: true,
        cloudRefreshToken: true,
      },
    });
  }

  return prisma.workspace.findMany({
    where: {
      users: {
        some: { id: user.id },
      },
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      cloudPath: true,
      cloudFolderId: true,
      cloudRefreshToken: true,
    },
  });
}

/** Obtiene autorizado espacio de trabajo dentro de documento acceso. */
export async function obtenerEspacioTrabajoAutorizado(user: UsuarioSolicitud, workspaceId: string) {
  const where =
    user.role === "ADMIN"
      ? { id: workspaceId }
      : {
          id: workspaceId,
          users: {
            some: { id: user.id },
          },
        };

  const workspace = await prisma.workspace.findFirst({
    where,
    include: {
      policies: true,
    },
  });
  if (!workspace) return null;
  return {
    ...workspace,
    defaultPassword: descifrarCampoSecreto("Workspace", "defaultPassword", workspace.id, workspace.defaultPassword) || "",
    cloudRefreshToken: descifrarCampoSecreto("Workspace", "cloudRefreshToken", workspace.id, workspace.cloudRefreshToken),
    policies: workspace.policies.map(policy => ({
      ...policy,
      password: descifrarCampoSecreto("SecurityPolicy", "password", policy.id, policy.password) || "",
    })),
  };
}

/** Obtiene contraseña opciones for espacios de trabajo dentro de documento acceso. */
export async function obtenerOpcionesContrasenaEspacios(workspaceIds: string[]) {
  const uniqueWorkspaceIds = [...new Set(workspaceIds.filter(Boolean))];
  if (uniqueWorkspaceIds.length === 0) return [];

  const [workspaces, policies] = await Promise.all([
    prisma.workspace.findMany({
      where: { id: { in: uniqueWorkspaceIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.securityPolicy.findMany({
      where: {
        OR: [{ workspaceId: null }, { workspaceId: { in: uniqueWorkspaceIds } }],
      },
      orderBy: [{ type: "desc" }, { priority: "desc" }, { target: "asc" }],
      select: {
        id: true,
        type: true,
        target: true,
        priority: true,
        workspaceId: true,
      },
    }),
  ]);

  const options: OpcionCredencialContrasena[] = [];

  for (const workspace of workspaces) {
    options.push({
      credentialKey: crearClaveCredencialPredeterminada(workspace.id),
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      sourceType: "DEFAULT",
      label: `Predeterminada de ${workspace.name}`,
      securityPolicyId: null,
      policyType: null,
      priority: -1,
    });

    for (const policy of policies) {
      if (policy.workspaceId && policy.workspaceId !== workspace.id) continue;

      options.push({
        credentialKey: crearClaveCredencialPolitica(workspace.id, policy.id),
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        sourceType: "POLICY",
        label: `${policy.type}: ${policy.target} (${workspace.name})`,
        securityPolicyId: policy.id,
        policyType: policy.type,
        priority: policy.priority,
      });
    }
  }

  return options.sort(ordenarOpcionesCredencial);
}

/** Construye permiso datos from keys dentro de documento acceso. */
export async function construirDatosPermisosDesdeClaves(userId: string, workspaceIds: string[], credentialKeys: string[]) {
  const allowedOptions = await obtenerOpcionesContrasenaEspacios(workspaceIds);
  const allowedByKey = new Map(allowedOptions.map(option => [option.credentialKey, option]));
  const uniqueKeys = [...new Set(credentialKeys.filter(Boolean))];

  return uniqueKeys
    .map(key => allowedByKey.get(key))
    .filter((option): option is OpcionCredencialContrasena => Boolean(option))
    .map(option => ({
      userId,
      workspaceId: option.workspaceId,
      securityPolicyId: option.securityPolicyId,
      credentialKey: option.credentialKey,
      sourceType: option.sourceType,
      label: option.label,
    }));
}

/** Gestiona usuario contraseña permisos dentro de documento acceso. */
export async function reemplazarPermisosContrasenaUsuario(userId: string, workspaceIds: string[], credentialKeys: string[]) {
  const grantData = await construirDatosPermisosDesdeClaves(userId, workspaceIds, credentialKeys);

  await prisma.$transaction([
    prisma.documentPasswordGrant.deleteMany({ where: { userId } }),
    ...(grantData.length > 0
      ? [
          prisma.documentPasswordGrant.createMany({
            data: grantData,
            skipDuplicates: true,
          }),
        ]
      : []),
  ]);
}

// RF-18
export async function obtenerContrasenasCandidatasUsuario(user: UsuarioSolicitud, workspace: Workspace) {
  const policies = await prisma.securityPolicy.findMany({
    where: {
      OR: [{ workspaceId: null }, { workspaceId: workspace.id }],
    },
    orderBy: [{ priority: "desc" }, { target: "asc" }],
  });

  if (user.role === "ADMIN" || user.documentAccessMode === ACCESO_DOCUMENTOS_GLOBAL) {
    return deduplicarCandidatas([
      ...policies.map(convertirPoliticaEnCandidata),
      convertirEspacioTrabajoEnCandidata(workspace),
    ]).sort(ordenarCandidatas);
  }

  const grants = await prisma.documentPasswordGrant.findMany({
    where: {
      userId: user.id,
      workspaceId: workspace.id,
    },
    include: {
      securityPolicy: true,
      workspace: true,
    },
  });

  return deduplicarCandidatas(convertirPermisosEnCandidatas(grants)).sort(ordenarCandidatas);
}

// RF-20
export async function obtenerCredencialCargaUsuario(user: UsuarioSolicitud, workspace: Workspace, credentialKey: string | null) {
  const options = await obtenerOpcionesContrasenaEspacios([workspace.id]);
  const fallbackKey = crearClaveCredencialPredeterminada(workspace.id);
  const requestedKey = credentialKey || fallbackKey;
  const selectedOption = options.find(option => option.credentialKey === requestedKey);

  if (!selectedOption) return null;

  if (user.role !== "ADMIN" && user.documentAccessMode !== ACCESO_DOCUMENTOS_GLOBAL) {
    const grant = await prisma.documentPasswordGrant.findUnique({
      where: {
        userId_credentialKey: {
          userId: user.id,
          credentialKey: selectedOption.credentialKey,
        },
      },
    });

    if (!grant) return null;
  }

  if (selectedOption.sourceType === "DEFAULT") {
    return {
      password: descifrarCampoSecreto("Workspace", "defaultPassword", workspace.id, workspace.defaultPassword) || "",
      label: selectedOption.label,
      sourceType: selectedOption.sourceType,
      policyId: null,
    };
  }

  const policy = await prisma.securityPolicy.findFirst({
    where: {
      id: selectedOption.securityPolicyId || "",
      OR: [{ workspaceId: null }, { workspaceId: workspace.id }],
    },
  });

  if (!policy) return null;

  return {
    password: descifrarCampoSecreto("SecurityPolicy", "password", policy.id, policy.password) || "",
    label: selectedOption.label,
    sourceType: selectedOption.sourceType,
    policyId: policy.id,
  };
}

// RF-18
function convertirEspacioTrabajoEnCandidata(workspace: Pick<Workspace, "defaultPassword" | "id" | "name">): ContrasenaCandidata {
  return {
    password: descifrarCampoSecreto("Workspace", "defaultPassword", workspace.id, workspace.defaultPassword) || "",
    sourceType: "DEFAULT",
    label: `Espacio: ${workspace.name}`,
    policyId: null,
    policyType: null,
    priority: -1,
  };
}

// RF-18
function convertirPoliticaEnCandidata(policy: Pick<SecurityPolicy, "id" | "password" | "type" | "target" | "priority">): ContrasenaCandidata {
  return {
    password: descifrarCampoSecreto("SecurityPolicy", "password", policy.id, policy.password) || "",
    sourceType: "POLICY",
    label: `${policy.type}: ${policy.target}`,
    policyId: policy.id,
    policyType: policy.type,
    priority: policy.priority,
  };
}

// RF-18
function convertirPermisosEnCandidatas(
  grants: Array<DocumentPasswordGrant & { securityPolicy: SecurityPolicy | null; workspace: Workspace }>
) {
  return grants
    .map(grant => {
      if (grant.sourceType === "DEFAULT") {
        return convertirEspacioTrabajoEnCandidata(grant.workspace);
      }

      if (grant.securityPolicy) {
        return convertirPoliticaEnCandidata(grant.securityPolicy);
      }

      return null;
    })
    .filter((candidate): candidate is ContrasenaCandidata => Boolean(candidate));
}

// RF-18
function deduplicarCandidatas(candidates: ContrasenaCandidata[]) {
  const byPassword = new Map<string, ContrasenaCandidata>();

  for (const candidate of candidates) {
    if (!candidate.password) continue;
    const existing = byPassword.get(candidate.password);
    if (!existing || ordenarCandidatas(candidate, existing) < 0) {
      byPassword.set(candidate.password, candidate);
    }
  }

  return [...byPassword.values()];
}

/** Gestiona credential opciones dentro de documento acceso. */
function ordenarOpcionesCredencial(a: OpcionCredencialContrasena, b: OpcionCredencialContrasena) {
  if (a.workspaceName !== b.workspaceName) return a.workspaceName.localeCompare(b.workspaceName);
  return ordenarPorPrioridadPolitica(a.policyType, a.priority, b.policyType, b.priority);
}

// RF-18
function ordenarCandidatas(a: ContrasenaCandidata, b: ContrasenaCandidata) {
  return ordenarPorPrioridadPolitica(a.policyType, a.priority, b.policyType, b.priority);
}

/** Gestiona by política priority dentro de documento acceso. */
function ordenarPorPrioridadPolitica(aType: string | null, aPriority: number, bType: string | null, bPriority: number) {
  /** Gestiona rank dentro de documento acceso. */
  const typeRank = (type: string | null) => {
    if (type === "VISUAL") return 0;
    if (type === "SEMANTIC") return 1;
    return 2;
  };

  const rankDiff = typeRank(aType) - typeRank(bType);
  if (rankDiff !== 0) return rankDiff;
  return bPriority - aPriority;
}

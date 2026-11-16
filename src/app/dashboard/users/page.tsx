"use client";
/**
 * Interfaz de administración de users/page.tsx; gestiona sus datos e interacciones.
 */

import { useState, useEffect } from "react";
import Image from "next/image";

/** Contrato de datos EspacioTrabajoUsuario utilizado por la pantalla. */
type EspacioTrabajoUsuario = {
  id: string;
  name: string;
  cloudPath: string;
};

/** Contrato de datos PermisoContrasena utilizado por la pantalla. */
type PermisoContrasena = {
  id: string;
  workspaceId: string;
  credentialKey: string;
  sourceType: string;
  label: string;
};

/** Contrato de datos OpcionContrasena utilizado por la pantalla. */
type OpcionContrasena = {
  credentialKey: string;
  workspaceId: string;
  workspaceName: string;
  sourceType: "DEFAULT" | "POLICY";
  label: string;
  policyType: string | null;
};

/** Contrato de datos UsuarioVista utilizado por la pantalla. */
type UsuarioVista = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  accessRole: "WEB_VIEWER" | "DESKTOP_SCANNER";
  documentAccessMode: "GLOBAL" | "PASSWORD_SCOPED";
  twoFactorEnabled: boolean;
  twoFactorConfirmedAt: string | null;
  workspaces: EspacioTrabajoUsuario[];
  documentPasswordGrants: PermisoContrasena[];
};

/** Contrato de datos ConfiguracionAutenticador utilizado por la pantalla. */
type ConfiguracionAutenticador = {
  email: string;
  twoFactorEnabled: boolean;
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
};

/** Renderiza PaginaUsuarios y coordina la experiencia de usuario. */
export default function PaginaUsuarios() {
  const [users, setUsers] = useState<UsuarioVista[]>([]);
  const [workspaces, setWorkspaces] = useState<EspacioTrabajoUsuario[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Estado del formulario.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedWorkspaces, setSelectedWorkspaces] = useState<string[]>([]);
  const [accessRole, setAccessRole] = useState<"WEB_VIEWER" | "DESKTOP_SCANNER">("DESKTOP_SCANNER");
  const [documentAccessMode, setDocumentAccessMode] = useState<"GLOBAL" | "PASSWORD_SCOPED">("PASSWORD_SCOPED");
  const [passwordGrantKeys, setPasswordGrantKeys] = useState<string[]>([]);
  const [passwordOptions, setPasswordOptions] = useState<OpcionContrasena[]>([]);

  // Modal para restablecer la contraseña.
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetUserName, setResetUserName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetMessage, setResetMessage] = useState("");

  // Modal de acceso a documentos.
  const [editingAccessUser, setEditingAccessUser] = useState<UsuarioVista | null>(null);
  const [editWorkspaceIds, setEditWorkspaceIds] = useState<string[]>([]);
  const [editAccessRole, setEditAccessRole] = useState<"WEB_VIEWER" | "DESKTOP_SCANNER">("DESKTOP_SCANNER");
  const [editAccessMode, setEditAccessMode] = useState<"GLOBAL" | "PASSWORD_SCOPED">("PASSWORD_SCOPED");
  const [editGrantKeys, setEditGrantKeys] = useState<string[]>([]);
  const [editPasswordOptions, setEditPasswordOptions] = useState<OpcionContrasena[]>([]);
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  // Modal de Authenticator.
  const [authenticatorUser, setAuthenticatorUser] = useState<UsuarioVista | null>(null);
  const [authenticatorSetup, setAuthenticatorSetup] = useState<ConfiguracionAutenticador | null>(null);
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [authenticatorMessage, setAuthenticatorMessage] = useState("");
  const [isAuthenticatorLoading, setIsAuthenticatorLoading] = useState(false);

  useEffect(() => {
    fetchUsers();
    fetchWorkspaces();
  }, []);

  useEffect(() => {
    loadPasswordOptions(selectedWorkspaces).then(options => {
      setPasswordOptions(options);
      setPasswordGrantKeys(prev => keepValidGrantKeys(prev, options));
    });
  }, [selectedWorkspaces]);

  useEffect(() => {
    if (!editingAccessUser) return;

    loadPasswordOptions(editWorkspaceIds).then(options => {
      setEditPasswordOptions(options);
      setEditGrantKeys(prev => keepValidGrantKeys(prev, options));
    });
  }, [editingAccessUser, editWorkspaceIds]);

  /** Consulta usuarios durante la interacción con pantalla users. */
  async function fetchUsers() {
    const res = await fetch("/api/users");
    const data = await res.json();
    setUsers(data);
    setIsLoading(false);
  }

  /** Consulta espacios de trabajo durante la interacción con pantalla users. */
  async function fetchWorkspaces() {
    const res = await fetch("/api/workspaces");
    const data = await res.json();
    setWorkspaces(data);
  }

  /** Carga contraseña opciones durante la interacción con pantalla users. */
  async function loadPasswordOptions(workspaceIds: string[]) {
    if (workspaceIds.length === 0) return [];

    const params = new URLSearchParams();
    workspaceIds.forEach(id => params.append("workspaceId", id));
    const res = await fetch(`/api/document-password-options?${params.toString()}`);
    if (!res.ok) return [];

    return res.json() as Promise<OpcionContrasena[]>;
  }

  // RF-01
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        password,
        role: "EMPLOYEE",
        accessRole,
        workspaceIds: selectedWorkspaces,
        documentAccessMode,
        passwordGrantKeys: accessRole === "WEB_VIEWER" && documentAccessMode !== "GLOBAL" ? passwordGrantKeys : [],
      }),
    });

    if (res.ok) {
      setName("");
      setEmail("");
      setPassword("");
      setSelectedWorkspaces([]);
      setAccessRole("DESKTOP_SCANNER");
      setDocumentAccessMode("PASSWORD_SCOPED");
      setPasswordGrantKeys([]);
      fetchUsers();
    } else {
      const data = await res.json();
      alert(data.error || "Error al crear usuario.");
    }
  };

  // RF-02
  const toggleUserStatus = async (id: string, currentStatus: boolean) => {
    const action = currentStatus ? "dar de baja" : "reactivar";
    if (!confirm(`¿Deseas ${action} a este usuario?`)) return;

    const res = await fetch(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !currentStatus }),
    });

    if (res.ok) {
      fetchUsers();
    } else {
      alert("Error al actualizar el estado del usuario.");
    }
  };

  /** Alterna espacio de trabajo durante la interacción con pantalla users. */
  const toggleWorkspace = (id: string) => {
    setSelectedWorkspaces(prev => 
      prev.includes(id) ? prev.filter(w => w !== id) : [...prev, id]
    );
  };

  /** Alterna contraseña permiso durante la interacción con pantalla users. */
  const togglePasswordGrant = (credentialKey: string) => {
    setPasswordGrantKeys(prev =>
      prev.includes(credentialKey) ? prev.filter(key => key !== credentialKey) : [...prev, credentialKey]
    );
  };

  /** Alterna edit espacio de trabajo durante la interacción con pantalla users. */
  const toggleEditWorkspace = (id: string) => {
    setEditWorkspaceIds(prev =>
      prev.includes(id) ? prev.filter(w => w !== id) : [...prev, id]
    );
  };

  /** Alterna edit contraseña permiso durante la interacción con pantalla users. */
  const toggleEditPasswordGrant = (credentialKey: string) => {
    setEditGrantKeys(prev =>
      prev.includes(credentialKey) ? prev.filter(key => key !== credentialKey) : [...prev, credentialKey]
    );
  };

  /** Abre restablecimiento modal durante la interacción con pantalla users. */
  const openResetModal = (userId: string, userName: string) => {
    setResetUserId(userId);
    setResetUserName(userName);
    setNewPassword("");
    setResetMessage("");
  };

  /** Abre acceso modal durante la interacción con pantalla users. */
  const openAccessModal = (user: UsuarioVista) => {
    setEditingAccessUser(user);
    setEditWorkspaceIds(user.workspaces.map(ws => ws.id));
    setEditAccessRole(user.accessRole || "DESKTOP_SCANNER");
    setEditAccessMode(user.documentAccessMode || "PASSWORD_SCOPED");
    setEditGrantKeys(user.documentPasswordGrants?.map(grant => grant.credentialKey) || []);
  };

  // RF-19
  const openAuthenticatorModal = async (user: UsuarioVista) => {
    setAuthenticatorUser(user);
    setAuthenticatorSetup(null);
    setAuthenticatorCode("");
    setAuthenticatorMessage("");

    if (!user.twoFactorEnabled) {
      await startAuthenticatorSetup(user.id);
    }
  };

  // RF-19
  const startAuthenticatorSetup = async (userId: string) => {
    setIsAuthenticatorLoading(true);
    setAuthenticatorMessage("");
    setAuthenticatorCode("");

    const res = await fetch(`/api/users/${userId}/authenticator`, {
      method: "POST",
    });
    const data = await res.json();

    setIsAuthenticatorLoading(false);
    if (res.ok) {
      setAuthenticatorSetup(data);
    } else {
      setAuthenticatorMessage(data.error || "Error al generar Authenticator.");
    }
  };

  // RF-19
  const confirmAuthenticatorSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authenticatorUser) return;

    setIsAuthenticatorLoading(true);
    setAuthenticatorMessage("");

    const res = await fetch(`/api/users/${authenticatorUser.id}/authenticator`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: authenticatorCode }),
    });
    const data = await res.json();

    setIsAuthenticatorLoading(false);
    if (res.ok) {
      setAuthenticatorMessage("Authenticator activado correctamente.");
      setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      fetchUsers();
      setAuthenticatorUser(prev => prev ? { ...prev, twoFactorEnabled: true, twoFactorConfirmedAt: data.twoFactorConfirmedAt } : prev);
    } else {
      setAuthenticatorMessage(data.error || "Código inválido.");
    }
  };

  // RF-19
  const disableAuthenticator = async () => {
    if (!authenticatorUser) return;
    if (!confirm(`¿Deseas desactivar Authenticator para ${authenticatorUser.name}?`)) return;

    setIsAuthenticatorLoading(true);
    setAuthenticatorMessage("");

    const res = await fetch(`/api/users/${authenticatorUser.id}/authenticator`, {
      method: "DELETE",
    });
    const data = await res.json();

    setIsAuthenticatorLoading(false);
    if (res.ok) {
      setAuthenticatorMessage("Authenticator desactivado.");
      setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      fetchUsers();
      setAuthenticatorUser(prev => prev ? { ...prev, twoFactorEnabled: false, twoFactorConfirmedAt: null } : prev);
    } else {
      setAuthenticatorMessage(data.error || "Error al desactivar Authenticator.");
    }
  };

  /** Gestiona save acceso durante la interacción con pantalla users. */
  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccessUser) return;

    setIsSavingAccess(true);
    const res = await fetch(`/api/users/${editingAccessUser.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceIds: editWorkspaceIds,
        accessRole: editAccessRole,
        documentAccessMode: editAccessMode,
        passwordGrantKeys: editAccessRole === "WEB_VIEWER" && editAccessMode !== "GLOBAL" ? editGrantKeys : [],
      }),
    });

    setIsSavingAccess(false);
    if (res.ok) {
      setEditingAccessUser(null);
      fetchUsers();
    } else {
      alert("Error al actualizar el acceso documental.");
    }
  };

  /** Gestiona restablecimiento contraseña durante la interacción con pantalla users. */
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;

    const res = await fetch(`/api/users/${resetUserId}/reset-password`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword }),
    });

    if (res.ok) {
      setResetMessage("Contraseña actualizada correctamente.");
      setNewPassword("");
      setTimeout(() => {
        setResetUserId(null);
        setResetMessage("");
      }, 2000);
    } else {
      const data = await res.json();
      setResetMessage(data.error || "No se pudo restablecer la contraseña.");
    }
  };

  /** Gestiona valid permiso keys durante la interacción con pantalla users. */
  function keepValidGrantKeys(currentKeys: string[], options: OpcionContrasena[]) {
    const allowedKeys = new Set(options.map(option => option.credentialKey));
    const byWorkspace = new Map(options.map(option => [option.credentialKey, option.workspaceId]));
    const nextKeys = currentKeys.filter(key => allowedKeys.has(key));
    const coveredWorkspaces = new Set(nextKeys.map(key => byWorkspace.get(key)).filter(Boolean));

    for (const option of options) {
      if (option.sourceType === "DEFAULT" && !coveredWorkspaces.has(option.workspaceId)) {
        nextKeys.push(option.credentialKey);
        coveredWorkspaces.add(option.workspaceId);
      }
    }

    return [...new Set(nextKeys)];
  }

  return (
    <div className="admin-page space-y-6">
      {/* Modal para restablecer la contraseña */}
      {resetUserId && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-xl">
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Forzar Rotación de Contraseña
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Resetear contraseña de: <strong>{resetUserName}</strong>
            </p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Nueva Contraseña</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              {resetMessage && (
                <div className={`text-sm p-3 rounded-md ${resetMessage.includes("correctamente") ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                  {resetMessage}
                </div>
              )}
              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setResetUserId(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700"
                >
                  Cambiar Contraseña
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de acceso a documentos */}
      {editingAccessUser && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full shadow-xl max-h-[88vh] overflow-y-auto">
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Editar acceso documental
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Usuario: <strong>{editingAccessUser.name}</strong>
            </p>
            <form onSubmit={handleSaveAccess} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Espacios asignados</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto border p-3 rounded-md bg-white">
                  {workspaces.map(ws => (
                    <label key={ws.id} className="flex items-center space-x-2 text-sm text-gray-900">
                      <input
                        type="checkbox"
                        checked={editWorkspaceIds.includes(ws.id)}
                        onChange={() => toggleEditWorkspace(ws.id)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-white"
                      />
                      <span>{ws.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Tipo de cuenta</label>
                <select
                  value={editAccessRole}
                  onChange={e => setEditAccessRole(e.target.value as "WEB_VIEWER" | "DESKTOP_SCANNER")}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
                >
                  <option value="DESKTOP_SCANNER">Operador de escritorio (escaneo)</option>
                  <option value="WEB_VIEWER">Visor web (jefatura/directivo)</option>
                </select>
              </div>

              {editAccessRole === "WEB_VIEWER" && (
                <>
              <div>
                <label className="block text-sm font-medium text-gray-700">Modo del visor</label>
                <select
                  value={editAccessMode}
                  onChange={e => setEditAccessMode(e.target.value as "GLOBAL" | "PASSWORD_SCOPED")}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
                >
                  <option value="PASSWORD_SCOPED">Por contraseña autorizada</option>
                  <option value="GLOBAL">Global dentro de sus espacios</option>
                </select>
              </div>

              {editAccessMode === "PASSWORD_SCOPED" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Contraseñas autorizadas</label>
                  {editPasswordOptions.length === 0 ? (
                    <p className="text-xs text-red-500">No hay contraseñas disponibles para los espacios seleccionados.</p>
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto border p-3 rounded-md bg-white">
                      {editPasswordOptions.map(option => (
                        <label key={option.credentialKey} className="flex items-start space-x-2 text-sm text-gray-900">
                          <input
                            type="checkbox"
                            checked={editGrantKeys.includes(option.credentialKey)}
                            onChange={() => toggleEditPasswordGrant(option.credentialKey)}
                            className="mt-0.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-white"
                          />
                          <span>
                            <span className="font-medium">{option.label}</span>
                            <span className="block text-xs text-gray-500">{option.sourceType === "DEFAULT" ? "Contraseña base" : option.policyType}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
                </>
              )}

              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setEditingAccessUser(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingAccess}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700 disabled:bg-indigo-300"
                >
                  {isSavingAccess ? "Guardando..." : "Guardar acceso"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Authenticator */}
      {authenticatorUser && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full shadow-xl max-h-[88vh] overflow-y-auto">
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Authenticator
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Usuario: <strong>{authenticatorUser.name}</strong>
            </p>

            <div className="mb-4 rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
              Estado actual:{" "}
              <span className={authenticatorUser.twoFactorEnabled ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
                {authenticatorUser.twoFactorEnabled ? "Activo" : "Pendiente de activación"}
              </span>
            </div>

            {authenticatorMessage && (
              <div className={`mb-4 rounded-md p-3 text-sm ${authenticatorMessage.includes("Error") || authenticatorMessage.includes("inválido") ? "bg-red-50 text-red-700 border border-red-200" : "bg-green-50 text-green-700 border border-green-200"}`}>
                {authenticatorMessage}
              </div>
            )}

            {isAuthenticatorLoading && (
              <p className="mb-4 text-sm text-gray-500">Procesando...</p>
            )}

            {authenticatorSetup ? (
              <form onSubmit={confirmAuthenticatorSetup} className="space-y-4">
                <div className="flex justify-center">
                  <Image
                    src={authenticatorSetup.qrCodeDataUrl}
                    alt={`QR Authenticator para ${authenticatorSetup.email}`}
                    width={240}
                    height={240}
                    unoptimized
                    className="h-60 w-60 rounded border border-gray-200 bg-white p-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Clave manual</label>
                  <div className="mt-1 break-all rounded-md border border-gray-200 bg-gray-50 p-2 font-mono text-xs text-gray-800">
                    {authenticatorSetup.secret}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Código de verificación</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    required
                    value={authenticatorCode}
                    onChange={e => setAuthenticatorCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
                    placeholder="123456"
                  />
                </div>
                <div className="flex justify-between gap-3">
                  {authenticatorUser.twoFactorEnabled && (
                    <button
                      type="button"
                      onClick={disableAuthenticator}
                      disabled={isAuthenticatorLoading}
                      className="px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 disabled:text-red-300"
                    >
                      Desactivar
                    </button>
                  )}
                  <div className="ml-auto flex gap-3">
                    <button
                      type="button"
                      onClick={() => setAuthenticatorUser(null)}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      disabled={isAuthenticatorLoading}
                      className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700 disabled:bg-indigo-300"
                    >
                      Confirmar código
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-gray-600">
                  Genera un QR para vincular esta cuenta con Google Authenticator o Microsoft Authenticator.
                </p>
                <div className="flex justify-between gap-3">
                  {authenticatorUser.twoFactorEnabled && (
                    <button
                      type="button"
                      onClick={disableAuthenticator}
                      disabled={isAuthenticatorLoading}
                      className="px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 disabled:text-red-300"
                    >
                      Desactivar
                    </button>
                  )}
                  <div className="ml-auto flex gap-3">
                    <button
                      type="button"
                      onClick={() => setAuthenticatorUser(null)}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
                    >
                      Cerrar
                    </button>
                    <button
                      type="button"
                      onClick={() => startAuthenticatorSetup(authenticatorUser.id)}
                      disabled={isAuthenticatorLoading}
                      className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700 disabled:bg-indigo-300"
                    >
                      Generar QR
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <h3 className="text-lg font-medium text-gray-900">Usuarios y accesos</h3>
        <p className="mt-2 text-sm text-gray-500">
          Crea cuentas, asigna espacios de trabajo y controla cómo accede cada persona a los documentos.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h4 className="text-md font-medium text-gray-900 mb-4">Crear usuario</h4>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Nombre</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Correo (Usuario)</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Contraseña Inicial</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Asignar Espacios de Trabajo</label>
              {workspaces.length === 0 ? (
                <p className="text-xs text-red-500">No hay espacios creados. Créalos primero.</p>
              ) : (
                <div className="space-y-2 max-h-32 overflow-y-auto border p-2 rounded-md bg-white">
                  {workspaces.map(ws => (
                    <label key={ws.id} className="flex items-center space-x-2 text-sm text-gray-900">
                      <input 
                        type="checkbox" 
                        checked={selectedWorkspaces.includes(ws.id)}
                        onChange={() => toggleWorkspace(ws.id)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-white"
                      />
                      <span>{ws.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Tipo de cuenta</label>
              <select
                value={accessRole}
                onChange={e => setAccessRole(e.target.value as "WEB_VIEWER" | "DESKTOP_SCANNER")}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
              >
                <option value="DESKTOP_SCANNER">Operador de escritorio (escaneo)</option>
                <option value="WEB_VIEWER">Visor web (jefatura/directivo)</option>
              </select>
              <p className="mt-1 text-xs text-gray-500">
                El operador usa la aplicación de escritorio. El visor web solo puede entrar a la página de documentos.
              </p>
            </div>
            {accessRole === "WEB_VIEWER" && (
              <>
            <div>
              <label className="block text-sm font-medium text-gray-700">Modo del visor documental</label>
              <select
                value={documentAccessMode}
                onChange={e => setDocumentAccessMode(e.target.value as "GLOBAL" | "PASSWORD_SCOPED")}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border text-gray-900 bg-white"
              >
                <option value="PASSWORD_SCOPED">Por contraseña autorizada</option>
                <option value="GLOBAL">Global dentro de sus espacios</option>
              </select>
            </div>
            {documentAccessMode === "PASSWORD_SCOPED" && selectedWorkspaces.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Contraseñas autorizadas</label>
                {passwordOptions.length === 0 ? (
                  <p className="text-xs text-red-500">No hay contraseñas disponibles.</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto border p-2 rounded-md bg-white">
                    {passwordOptions.map(option => (
                      <label key={option.credentialKey} className="flex items-start space-x-2 text-sm text-gray-900">
                        <input
                          type="checkbox"
                          checked={passwordGrantKeys.includes(option.credentialKey)}
                          onChange={() => togglePasswordGrant(option.credentialKey)}
                          className="mt-0.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-white"
                        />
                        <span>
                          <span className="font-medium">{option.label}</span>
                          <span className="block text-xs text-gray-500">{option.sourceType === "DEFAULT" ? "Contraseña base" : option.policyType}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
              </>
            )}
            <button type="submit" className="w-full bg-indigo-600 text-white rounded-md py-2 px-4 text-sm font-medium hover:bg-indigo-700">
              Crear Credenciales
            </button>
          </form>
        </div>

        <div className="md:col-span-2 bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100">
            <h4 className="text-md font-medium text-gray-900">Directorio de usuarios</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Empleado</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Estado / Rol</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Espacios asignados</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {isLoading ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">Cargando...</td></tr>
                ) : users.map(user => (
                  <tr key={user.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{user.name}</div>
                      <div className="text-sm text-gray-500">{user.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${user.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {user.isActive ? 'Activo' : 'Desactivado'}
                      </span>
                      <div className="text-xs text-gray-500 mt-1">{user.role}</div>
                      <div className="text-xs text-gray-500 mt-1">
                        {user.accessRole === "WEB_VIEWER" ? "Visor web" : "Operador escritorio"}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {user.accessRole === "WEB_VIEWER"
                          ? user.documentAccessMode === "GLOBAL" ? "Acceso global" : `${user.documentPasswordGrants?.length || 0} contraseña(s)`
                          : "Sin acceso web a documentos"}
                      </div>
                      <div className={`text-xs mt-1 ${user.twoFactorEnabled ? "text-green-700" : "text-amber-700"}`}>
                        Authenticator: {user.twoFactorEnabled ? "Activo" : "Inactivo"}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {user.workspaces.map(ws => (
                          <span key={ws.id} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                            {ws.name}
                          </span>
                        ))}
                        {user.workspaces.length === 0 && <span className="text-xs text-gray-400">Sin acceso</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      <button
                        onClick={() => openAuthenticatorModal(user)}
                        className="text-emerald-700 hover:text-emerald-900"
                      >
                        Authenticator
                      </button>
                      {user.role !== 'ADMIN' && (
                        <>
                          <button
                            onClick={() => openResetModal(user.id, user.name)}
                            className="text-indigo-600 hover:text-indigo-900"
                          >
                            Resetear Clave
                          </button>
                          <button
                            onClick={() => openAccessModal(user)}
                            className="text-blue-600 hover:text-blue-900"
                          >
                            Editar Acceso
                          </button>
                          <button 
                            onClick={() => toggleUserStatus(user.id, user.isActive)}
                            className={`${user.isActive ? 'text-red-600 hover:text-red-900' : 'text-green-600 hover:text-green-900'}`}
                          >
                            {user.isActive ? 'Dar de Baja' : 'Reactivar'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

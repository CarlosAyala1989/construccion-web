/**
 * Utilidades compartidas de Google Drive para servicios de la aplicación documental.
 */
import { prisma } from "@/lib/prisma";
import { createHash, randomUUID, timingSafeEqual } from "crypto";
import { descifrarCampoSecreto } from "@/lib/mysql-secrets";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const GOOGLE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024;
const DRIVE_REQUEST_TIMEOUT_MS = 30_000;
const DRIVE_MAX_RECOVERY_ATTEMPTS = 4;
export const DRIVE_FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
export const DRIVE_SHA256_PROPERTY = "sha256";

/** Describe los campos y tipos de Drive PDF archivo. */
export type ArchivoPdfDrive = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
};

/** Describe los campos y tipos de Drive carpeta elemento. */
export type ElementoCarpetaDrive = ArchivoPdfDrive;

/** Describe los campos y tipos de Google credenciales. */
type CredencialesGoogle = {
  clientId: string;
  clientSecret: string;
};

/** Describe los campos y tipos de Google error payload. */
type CargaErrorGoogle = {
  error?: string;
  error_description?: string;
  message?: string;
};

/** Agrupa la lógica de Google Drive error y su estado asociado. */
export class ErrorGoogleDrive extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ErrorGoogleDrive";
    this.status = status;
    this.code = code;
  }
}

/** Obtiene Google Drive error estado dentro de Google Drive. */
export function obtenerEstadoErrorGoogleDrive(error: unknown, estadoAlternativo = 500) {
  return error instanceof ErrorGoogleDrive ? error.status : estadoAlternativo;
}

/** Obtiene Drive acceso token dentro de Google Drive. */
export async function obtenerTokenAccesoDrive(refreshToken: string) {
  const credentials = await obtenerCredencialesGoogle();

  if (!credentials.clientId || !credentials.clientSecret) {
    throw new ErrorGoogleDrive("Credenciales OAuth de Google Drive no configuradas.", 500, "missing_google_credentials");
  }

  if (!refreshToken.trim()) {
    throw new ErrorGoogleDrive(
      "Este espacio no tiene un refresh token de Google Drive guardado. Reconecta la carpeta de Google Drive.",
      400,
      "missing_refresh_token"
    );
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
    }),
  });

  if (!response.ok) {
    const payload = await leerErrorGoogle(response);
    console.error("[google-drive] token refresh failed", {
      status: response.status,
      code: payload.error,
      description: payload.error_description || payload.message,
    });

    throw construirErrorTokenGoogle(payload, response.status);
  }

  const data = await response.json();
  return String(data.access_token || "");
}

/** Lista Drive PDF dentro de Google Drive. */
export async function listarPdfDrive(folderId: string, accessToken: string) {
  const files: ArchivoPdfDrive[] = [];
  let pageToken = "";

  do {
    const query = `'${folderId}' in parents and mimeType='application/pdf' and trashed=false`;
    const params = new URLSearchParams({
      q: query,
      fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)",
      orderBy: "modifiedTime desc",
      pageSize: "100",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });

    if (pageToken) params.set("pageToken", pageToken);

    const response = await fetch(`${GOOGLE_FILES_URL}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const payload = await leerErrorGoogle(response);
      throw new ErrorGoogleDrive(
        payload.error_description || payload.message || "No se pudieron listar los documentos de Google Drive.",
        response.status === 401 || response.status === 403 ? response.status : 502,
        payload.error
      );
    }

    const data = await response.json();
    files.push(...(data.files || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return files;
}

/** Lista Drive carpeta dentro de Google Drive. */
export async function listarCarpetaDrive(folderId: string, accessToken: string) {
  const items: ElementoCarpetaDrive[] = [];
  let pageToken = "";

  do {
    const query = `'${folderId}' in parents and trashed=false and (mimeType='application/pdf' or mimeType='${DRIVE_FOLDER_MIME_TYPE}')`;
    const params = new URLSearchParams({
      q: query,
      fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)",
      orderBy: "name_natural",
      pageSize: "100",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });

    if (pageToken) params.set("pageToken", pageToken);

    const response = await fetch(`${GOOGLE_FILES_URL}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const payload = await leerErrorGoogle(response);
      throw new ErrorGoogleDrive(
        payload.error_description || payload.message || "No se pudo listar la carpeta de Google Drive.",
        response.status === 401 || response.status === 403 ? response.status : 502,
        payload.error
      );
    }

    const data = await response.json();
    items.push(...(data.files || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return items.sort((left, right) => {
    const leftFolder = left.mimeType === DRIVE_FOLDER_MIME_TYPE;
    const rightFolder = right.mimeType === DRIVE_FOLDER_MIME_TYPE;
    if (leftFolder !== rightFolder) return leftFolder ? -1 : 1;
    return left.name.localeCompare(right.name, "es");
  });
}

/** Obtiene Drive archivo metadatos dentro de Google Drive. */
export async function obtenerMetadatosArchivoDrive(fileId: string, accessToken: string) {
  const params = new URLSearchParams({
    fields: "id,name,mimeType,size,parents,modifiedTime,appProperties",
    supportsAllDrives: "true",
  });

  const response = await fetch(`${GOOGLE_FILES_URL}/${encodeURIComponent(fileId)}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const payload = await leerErrorGoogle(response);
    throw new ErrorGoogleDrive(
      payload.error_description || payload.message || "No se pudo leer la metadata del documento en Drive.",
      response.status === 401 || response.status === 403 || response.status === 404 ? response.status : 502,
      payload.error
    );
  }

  return response.json() as Promise<ArchivoPdfDrive & { parents?: string[] }>;
}

/** Comprueba Drive elemento within carpeta dentro de Google Drive. */
export async function estaElementoDriveEnCarpeta(itemId: string, rootFolderId: string, accessToken: string) {
  if (itemId === rootFolderId) return true;

  const pending = [itemId];
  const visited = new Set<string>();

  while (pending.length > 0 && visited.size < 100) {
    const currentId = pending.shift();
    if (!currentId || visited.has(currentId)) continue;
    visited.add(currentId);

    const metadata = await obtenerMetadatosArchivoDrive(currentId, accessToken);
    for (const parentId of metadata.parents || []) {
      if (parentId === rootFolderId) return true;
      if (!visited.has(parentId)) pending.push(parentId);
    }
  }

  return false;
}

/** Descarga Drive archivo dentro de Google Drive. */
export async function descargarArchivoDrive(fileId: string, accessToken: string) {
  const params = new URLSearchParams({
    alt: "media",
    supportsAllDrives: "true",
  });

  const response = await fetch(`${GOOGLE_FILES_URL}/${encodeURIComponent(fileId)}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const payload = await leerErrorGoogle(response);
    throw new ErrorGoogleDrive(
      payload.error_description || payload.message || "No se pudo descargar el PDF desde Google Drive.",
      response.status === 401 || response.status === 403 || response.status === 404 ? response.status : 502,
      payload.error
    );
  }

  return Buffer.from(await response.arrayBuffer());
}

/** Sube Drive PDF dentro de Google Drive. */
export async function subirPdfDrive(folderId: string, fileName: string, pdfBuffer: Buffer, accessToken: string) {
  const sha256 = calcularSha256(pdfBuffer);
  const availableFileName = await evitarColisionNombreDrive(folderId, fileName, accessToken);
  const storedFile = pdfBuffer.byteLength < 5 * 1024 * 1024
    ? await subirPdfDriveSimple(folderId, availableFileName, pdfBuffer, sha256, accessToken)
    : await subirPdfDriveReanudable(folderId, availableFileName, pdfBuffer, sha256, accessToken);

  return { ...storedFile, sha256 };
}

// RF-14
async function evitarColisionNombreDrive(folderId: string, fileName: string, accessToken: string) {
  const files = await listarPdfDrive(folderId, accessToken);
  const existingNames = new Set(files.map(file => file.name));
  if (!existingNames.has(fileName)) return fileName;

  const extensionIndex = fileName.lastIndexOf(".");
  const hasExtension = extensionIndex > 0;
  const baseName = hasExtension ? fileName.slice(0, extensionIndex) : fileName;
  const extension = hasExtension ? fileName.slice(extensionIndex) : "";
  let version = 2;
  let candidate = `${baseName}_v${version}${extension}`;

  while (existingNames.has(candidate)) {
    version += 1;
    candidate = `${baseName}_v${version}${extension}`;
  }

  return candidate;
}

/** Calcula SHA-256 dentro de Google Drive. */
export function calcularSha256(contenidoArchivo: Buffer) {
  return createHash("sha256").update(contenidoArchivo).digest("hex");
}

/** Verifica Drive archivo SHA-256 dentro de Google Drive. */
export function verificarSha256ArchivoDrive(contenidoArchivo: Buffer, sha256Esperado?: string) {
  if (!sha256Esperado) {
    throw new ErrorGoogleDrive(
      "No se puede verificar la integridad del archivo porque no tiene una huella SHA-256 registrada.",
      409,
      "sha256_missing"
    );
  }

  const normalizedExpected = sha256Esperado.toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedExpected)) {
    throw new ErrorGoogleDrive(
      "La huella SHA-256 registrada no es válida. El archivo no puede abrirse de forma segura.",
      409,
      "sha256_invalid"
    );
  }

  const actualSha256 = calcularSha256(contenidoArchivo);
  const matches = timingSafeEqual(
    Buffer.from(actualSha256, "hex"),
    Buffer.from(normalizedExpected, "hex")
  );

  if (!matches) {
    throw new ErrorGoogleDrive(
      "El archivo fue modificado y no es el mismo que se envió originalmente. La verificación SHA-256 falló.",
      409,
      "sha256_mismatch"
    );
  }

  return actualSha256;
}

/** Realiza upload Drive PDF dentro de Google Drive. */
async function subirPdfDriveSimple(folderId: string, fileName: string, pdfBuffer: Buffer, sha256: string, accessToken: string) {
  const boundary = `gobernanza_${randomUUID()}`;
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: "application/pdf",
    appProperties: { [DRIVE_SHA256_PROPERTY]: sha256 },
  };

  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`),
    Buffer.from(JSON.stringify(metadata)),
    Buffer.from(`\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`),
    pdfBuffer,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const response = await fetch(`${GOOGLE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": String(body.byteLength),
    },
    body: new Uint8Array(body),
  });

  if (!response.ok) {
    const payload = await leerErrorGoogle(response);
    throw new ErrorGoogleDrive(
      payload.error_description || payload.message || "No se pudo subir el PDF a Google Drive.",
      response.status === 401 || response.status === 403 ? response.status : 502,
      payload.error
    );
  }

  return response.json() as Promise<{ id: string; name: string }>;
}

/** Realiza upload Drive PDF dentro de Google Drive. */
export async function subirPdfDriveReanudable(folderId: string, fileName: string, pdfBuffer: Buffer, sha256: string, accessToken: string) {
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: "application/pdf",
    appProperties: { [DRIVE_SHA256_PROPERTY]: sha256 },
  };

  let urlCarga = await iniciarSesionDriveReanudable(metadata, pdfBuffer.byteLength, accessToken);
  let offset = 0;
  let recoveryAttempts = 0;
  let restartedExpiredSession = false;

  while (offset < pdfBuffer.byteLength) {
    const endExclusive = Math.min(offset + DRIVE_RESUMABLE_CHUNK_BYTES, pdfBuffer.byteLength);
    const chunk = pdfBuffer.subarray(offset, endExclusive);
    let response: Response | null = null;
    try {
      response = await fetch(urlCarga, {
        method: "PUT",
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": String(chunk.byteLength),
          "Content-Range": `bytes ${offset}-${endExclusive - 1}/${pdfBuffer.byteLength}`,
        },
        body: new Uint8Array(chunk),
        signal: AbortSignal.timeout(DRIVE_REQUEST_TIMEOUT_MS),
      });
    } catch {
      response = null;
    }

    if (response?.status === 200 || response?.status === 201) {
      return response.json() as Promise<{ id: string; name: string }>;
    }
    if (response?.status === 308) {
      const confirmedOffset = obtenerOffsetConfirmadoDrive(response, pdfBuffer.byteLength);
      recoveryAttempts = confirmedOffset > offset ? 0 : recoveryAttempts + 1;
      if (recoveryAttempts > DRIVE_MAX_RECOVERY_ATTEMPTS) {
        throw new ErrorGoogleDrive("Drive no confirmó progreso en la carga reanudable.", 502, "resumable_no_progress");
      }
      offset = confirmedOffset;
      continue;
    }

    if (response && (response.status === 401 || response.status === 403)) {
      throw new ErrorGoogleDrive("Google Drive rechazó la autorización de carga.", response.status);
    }

    const expired = response?.status === 404 || response?.status === 410;
    if (expired) {
      if (restartedExpiredSession) {
        throw new ErrorGoogleDrive("La sesión reanudable de Google Drive caducó nuevamente.", 502, "resumable_session_expired");
      }
      urlCarga = await iniciarSesionDriveReanudable(metadata, pdfBuffer.byteLength, accessToken);
      offset = 0;
      restartedExpiredSession = true;
      continue;
    }

    recoveryAttempts += 1;
    if (recoveryAttempts > DRIVE_MAX_RECOVERY_ATTEMPTS) {
      throw new ErrorGoogleDrive("La carga reanudable excedió los intentos de recuperación.", 502, "resumable_retries_exhausted");
    }

    const status = await consultarSesionDriveReanudable(urlCarga, pdfBuffer.byteLength);
    if (status.completed) return status.completed;
    if (status.expired) {
      if (restartedExpiredSession) {
        throw new ErrorGoogleDrive("La sesión reanudable de Google Drive caducó nuevamente.", 502, "resumable_session_expired");
      }
      urlCarga = await iniciarSesionDriveReanudable(metadata, pdfBuffer.byteLength, accessToken);
      offset = 0;
      restartedExpiredSession = true;
      continue;
    }
    if (status.offset === undefined) {
      throw new ErrorGoogleDrive("No se pudo recuperar el estado de la carga reanudable.", 502, "resumable_status_unknown");
    }
    offset = status.offset;
  }

  throw new ErrorGoogleDrive("Google Drive no confirmó la carga reanudable.", 502, "resumable_not_confirmed");
}

async function iniciarSesionDriveReanudable(
  metadata: Record<string, unknown>,
  tamanoArchivo: number,
  accessToken: string
) {
  const initResponse = await fetch(`${GOOGLE_UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "application/pdf",
      "X-Upload-Content-Length": String(tamanoArchivo),
    },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(DRIVE_REQUEST_TIMEOUT_MS),
  });

  if (!initResponse.ok) {
    const payload = await leerErrorGoogle(initResponse);
    throw new ErrorGoogleDrive(
      payload.error_description || payload.message || "No se pudo iniciar la subida resumable a Google Drive.",
      initResponse.status === 401 || initResponse.status === 403 ? initResponse.status : 502,
      payload.error
    );
  }

  const urlCarga = initResponse.headers.get("Location");
  if (!urlCarga) {
    throw new Error("Google Drive no devolvió URL de subida.");
  }
  return urlCarga;
}

async function consultarSesionDriveReanudable(urlCarga: string, tamanoArchivo: number) {
  try {
    const response = await fetch(urlCarga, {
      method: "PUT",
      headers: {
        "Content-Length": "0",
        "Content-Range": `bytes */${tamanoArchivo}`,
      },
      body: new Uint8Array(),
      signal: AbortSignal.timeout(DRIVE_REQUEST_TIMEOUT_MS),
    });
    if (response.status === 200 || response.status === 201) {
      return { completed: await response.json() as { id: string; name: string } };
    }
    if (response.status === 308) {
      return { offset: obtenerOffsetConfirmadoDrive(response, tamanoArchivo) };
    }
    if (response.status === 404 || response.status === 410) return { expired: true };
    return {};
  } catch {
    return {};
  }
}

function obtenerOffsetConfirmadoDrive(response: Response, tamanoArchivo: number) {
  const match = /^bytes=0-(\d+)$/.exec(response.headers.get("Range") || "");
  if (!match) return 0;
  return Math.min(Number(match[1]) + 1, tamanoArchivo);
}

/** Obtiene Google credenciales dentro de Google Drive. */
export async function obtenerCredencialesGoogle(): Promise<CredencialesGoogle> {
  const envCredentials = {
    clientId: (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
  };

  const config = await prisma.config.findFirst({
    select: { id: true, cloudCredentials: true },
  });

  if (!config?.cloudCredentials) return envCredentials;

  const plaintext = descifrarCampoSecreto("Config", "cloudCredentials", config.id, config.cloudCredentials);
  try {
    const parsed = JSON.parse(plaintext || "");
    const storedCredentials = {
      clientId: String(parsed.clientId || "").trim(),
      clientSecret: String(parsed.clientSecret || "").trim(),
    };

    if (storedCredentials.clientId && storedCredentials.clientSecret) {
      return storedCredentials;
    }

    return envCredentials;
  } catch {
    return envCredentials;
  }
}

/** Lee Google error dentro de Google Drive. */
export async function leerErrorGoogle(response: Response): Promise<CargaErrorGoogle> {
  const text = await response.text().catch(() => "");
  if (!text) return {};

  try {
    const parsed = JSON.parse(text);
    if (parsed?.error && typeof parsed.error === "object") {
      return {
        error: parsed.error.status || parsed.error.code,
        message: parsed.error.message,
      };
    }

    return {
      error: parsed.error,
      error_description: parsed.error_description,
      message: parsed.message,
    };
  } catch {
    return { message: text.slice(0, 300) };
  }
}

/** Construye Google token error dentro de Google Drive. */
function construirErrorTokenGoogle(payload: CargaErrorGoogle, status: number) {
  const code = payload.error || "google_token_error";
  const description = payload.error_description || payload.message || "";

  if (code === "invalid_grant") {
    return new ErrorGoogleDrive(
      "La conexión de Google Drive expiró o fue revocada. Reconecta la carpeta de Google Drive.",
      401,
      code
    );
  }

  if (code === "invalid_client" || code === "unauthorized_client") {
    return new ErrorGoogleDrive(
      "Las credenciales OAuth de Google Drive no coinciden con el token guardado. Verifica el Client ID y Client Secret y reconecta la carpeta.",
      502,
      code
    );
  }

  return new ErrorGoogleDrive(
    description || "No se pudo renovar el token de Google Drive.",
    status === 400 || status === 401 || status === 403 ? status : 502,
    code
  );
}

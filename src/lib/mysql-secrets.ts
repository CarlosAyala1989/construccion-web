import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const PREFIX = "dzen:v1";
const KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;
const ENV_KEYS = "DOCUZEN_SECRET_KEYS";
const ENV_ACTIVE_KEY = "DOCUZEN_SECRET_ACTIVE_KEY_ID";

type KeyRing = { activeKeyId: string; keys: Map<string, Buffer> };

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64url");
}

function loadKeyRing(): KeyRing {
  const activeKeyId = String(process.env[ENV_ACTIVE_KEY] || "").trim();
  if (!KEY_ID_PATTERN.test(activeKeyId)) {
    throw new Error(`${ENV_ACTIVE_KEY} no est\u00e1 configurada correctamente.`);
  }

  let configured: Record<string, unknown>;
  try {
    configured = JSON.parse(process.env[ENV_KEYS] || "");
  } catch {
    throw new Error(`${ENV_KEYS} debe ser un objeto JSON de claves Base64.`);
  }

  const keys = new Map<string, Buffer>();
  for (const [keyId, encodedKey] of Object.entries(configured)) {
    if (!KEY_ID_PATTERN.test(keyId) || typeof encodedKey !== "string") continue;
    const key = Buffer.from(encodedKey, "base64");
    if (key.length !== 32) {
      throw new Error(`La clave ${keyId} debe contener exactamente 32 bytes.`);
    }
    keys.set(keyId, key);
  }
  if (!keys.has(activeKeyId)) {
    throw new Error(`La clave activa ${activeKeyId} no existe en ${ENV_KEYS}.`);
  }
  return { activeKeyId, keys };
}

export function construirAadSecreto(table: string, field: string, id: string): string {
  return `docuzen:mysql:${table}:${field}:${id}`;
}

export function esSecretoCifrado(value: string | null | undefined): boolean {
  return Boolean(value?.startsWith(`${PREFIX}:`));
}

export function requiereRecifradoSecreto(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const activeKeyId = loadKeyRing().activeKeyId;
  return !value.startsWith(`${PREFIX}:${activeKeyId}:`);
}

export function cifrarSecretoMysql(value: string, aad: string): string {
  const keyRing = loadKeyRing();
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyRing.keys.get(keyRing.activeKeyId)!, nonce);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const ciphertextAndTag = Buffer.concat([encrypted, cipher.getAuthTag()]);
  return `${PREFIX}:${keyRing.activeKeyId}:${base64Url(nonce)}:${base64Url(ciphertextAndTag)}`;
}

export function descifrarSecretoMysql(value: string | null | undefined, aad: string): string | null {
  if (value === null || value === undefined) return null;
  if (!esSecretoCifrado(value)) return value;

  const parts = value.split(":");
  if (parts.length !== 5 || `${parts[0]}:${parts[1]}` !== PREFIX) {
    throw new Error("El envelope de secreto MySQL no es v\u00e1lido.");
  }
  const [, , keyId, nonceEncoded, payloadEncoded] = parts;
  const keyRing = loadKeyRing();
  const key = keyRing.keys.get(keyId);
  if (!key) throw new Error(`No se encontr\u00f3 la clave ${keyId} requerida para descifrar.`);

  const nonce = Buffer.from(nonceEncoded, "base64url");
  const payload = Buffer.from(payloadEncoded, "base64url");
  if (nonce.length !== 12 || payload.length < 16) throw new Error("El envelope de secreto MySQL est\u00e1 truncado.");
  const ciphertext = payload.subarray(0, -16);
  const tag = payload.subarray(-16);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function cifrarCampoSecreto(table: string, field: string, id: string, value: string | null | undefined) {
  if (value === null || value === undefined) return null;
  return cifrarSecretoMysql(value, construirAadSecreto(table, field, id));
}

export function descifrarCampoSecreto(table: string, field: string, id: string, value: string | null | undefined) {
  return descifrarSecretoMysql(value, construirAadSecreto(table, field, id));
}

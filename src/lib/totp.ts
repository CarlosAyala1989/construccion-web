/**
 * Funciones de servicio para TOTP.
 */
// RF-19

import QRCode from "qrcode";
import { generateSecret, generateURI, verify } from "otplib";

const EMISOR_AUTENTICADOR_PREDETERMINADO = "Gobernanza Documental";
const PERIODO_TOTP_SEGUNDOS = 30;
const DIGITOS_TOTP = 6;

/** Define los datos de authenticator setup. */
export type ConfiguracionAutenticador = {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
};

/** Crea TOTP secreto en TOTP. */
export function crearSecretoTotp() {
  return generateSecret({ length: 20 });
}

/** Crea authenticator setup en TOTP. */
export async function crearConfiguracionAutenticador(email: string, secret = crearSecretoTotp()): Promise<ConfiguracionAutenticador> {
  const issuer = process.env.AUTHENTICATOR_ISSUER || EMISOR_AUTENTICADOR_PREDETERMINADO;
  const otpauthUrl = generateURI({
    issuer,
    label: email,
    secret,
    digits: DIGITOS_TOTP,
    period: PERIODO_TOTP_SEGUNDOS,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });

  return {
    secret,
    otpauthUrl,
    qrCodeDataUrl,
  };
}

/** Verifica TOTP código en TOTP. */
export async function verificarCodigoTotp(secret: string | null | undefined, code: string | null | undefined) {
  const normalizedCode = code?.replace(/\s+/g, "") || "";

  if (!secret || !/^\d{6}$/.test(normalizedCode)) {
    return false;
  }

  try {
    const result = await verify({
      secret,
      token: normalizedCode,
      epochTolerance: PERIODO_TOTP_SEGUNDOS,
    });

    return result.valid;
  } catch {
    return false;
  }
}

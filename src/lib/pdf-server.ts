/**
 * Utilidades compartidas de PDF server para servicios de la aplicación documental.
 */
import { execFile } from "child_process";
import { randomBytes, randomUUID } from "crypto";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";
import { promisify } from "util";
import type { ContrasenaCandidata } from "@/lib/document-access";

const execFileAsync = promisify(execFile);
const GHOSTSCRIPT_BIN = process.env.GHOSTSCRIPT_BIN || (process.platform === "win32" ? "gswin64c.exe" : "gs");
const QPDF_BIN = process.env.QPDF_BIN || "qpdf";
const ESCALA_RENDERIZADO_PDF = Number(process.env.ESCALA_RENDERIZADO_PDF || "1.5");
const MAXIMO_PAGINAS_RENDERIZADO_PDF = Number(process.env.MAXIMO_PAGINAS_RENDERIZADO_PDF || "60");
const TIEMPO_ESPERA_GHOSTSCRIPT_MS = 120_000;
const MAXIMO_BUFFER_GHOSTSCRIPT_BYTES = 1024 * 1024;
const NIVEL_COMPATIBILIDAD_SALIDA_PDF = "1.4";
const LONGITUD_MAXIMA_CONTRASENA_PDF_BYTES = 127;
const PRIMER_NUMERO_PAGINA_PDF = 1;
const CODIGO_CONTRASENA_PDF_INVALIDA = 1;
const CODIGO_CONTRASENA_PDF_REQUERIDA = 2;
const HTTP_ERROR_INTERNO_SERVIDOR = 500;
const HTTP_ENTIDAD_NO_PROCESABLE = 422;
const STANDARD_FONT_DATA_URL = pathToFileURL(
  path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep
).href;
const CMAP_URL = pathToFileURL(
  path.join(process.cwd(), "node_modules", "pdfjs-dist", "cmaps") + path.sep
).href;

/** Describe los campos y tipos de PDF rewrite result. */
export type ResultadoReescrituraPdf = {
  buffer: Buffer;
  matched: ContrasenaCandidata | null;
};

/** Describe los campos y tipos de PDF image render result. */
export type ResultadoRenderizadoImagenesPdf = {
  pages: Array<{
    pageNumber: number;
    buffer: Buffer;
  }>;
  matched: ContrasenaCandidata | null;
};

/** Agrupa la lógica de PDF processing error y su estado asociado. */
export class ErrorProcesamientoPdf extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string, cause?: unknown) {
    super(message);
    this.name = "ErrorProcesamientoPdf";
    this.status = status;
    this.code = code;
    this.cause = cause;
  }
}

// RF-18 — Devuelve el código HTTP asociado al error de procesamiento PDF.
export function obtenerEstadoErrorProcesamientoPdf(
  error: unknown,
  estadoAlternativo = HTTP_ERROR_INTERNO_SERVIDOR
) {
  return error instanceof ErrorProcesamientoPdf ? error.status : estadoAlternativo;
}

// RF-18 — Prueba contraseñas autorizadas y garantiza la limpieza de temporales.
export async function descifrarPdfParaVisualizacion(
  pdfBuffer: Buffer,
  candidates: ContrasenaCandidata[]
): Promise<ResultadoReescrituraPdf> {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "gobernanza-pdf-"));

  try {
    const inputPath = path.join(tempDir, `${randomUUID()}.pdf`);
    await writeFile(inputPath, pdfBuffer);

    const noPasswordResult = await intentarReescribirPdf(inputPath, tempDir, null);
    if (noPasswordResult) {
      return { buffer: noPasswordResult, matched: null };
    }

    for (const candidate of candidates) {
      const rewritten = await intentarReescribirPdf(inputPath, tempDir, candidate.password);
      if (rewritten) {
        return { buffer: rewritten, matched: candidate };
      }
    }

    throw new Error("No tienes una contraseña autorizada para abrir este PDF.");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

// RF-18 — Renderiza las páginas con una contraseña válida y devuelve sus imágenes.
export async function renderizarImagenesPdfParaVisualizacion(
  pdfBuffer: Buffer,
  candidates: ContrasenaCandidata[]
): Promise<ResultadoRenderizadoImagenesPdf> {
  const noPasswordPages = await intentarRenderizarPdfAImagenes(pdfBuffer, null);
  if (noPasswordPages) {
    return { pages: noPasswordPages, matched: null };
  }

  for (const candidate of candidates) {
    const pages = await intentarRenderizarPdfAImagenes(pdfBuffer, candidate.password);
    if (pages) {
      return { pages, matched: candidate };
    }
  }

  throw new ErrorProcesamientoPdf(
    "No tienes una contraseña autorizada para abrir este PDF.",
    403,
    "pdf_password_not_authorized"
  );
}

// RF-20 — Cifra el PDF temporalmente y devuelve su contenido para almacenamiento.
export async function cifrarPdfParaAlmacenamiento(pdfBuffer: Buffer, password: string) {
  if (!password || !esContrasenaPdfTransportable(password)) {
    throw new ErrorProcesamientoPdf(
      "La contraseña PDF debe tener entre 1 y 127 bytes UTF-8 y no contener saltos de línea ni NUL.",
      HTTP_ENTIDAD_NO_PROCESABLE,
      "pdf_invalid_encryption_password"
    );
  }

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "gobernanza-pdf-"));

  try {
    const inputPath = path.join(tempDir, `${randomUUID()}.pdf`);
    const outputPath = path.join(tempDir, `${randomUUID()}.pdf`);
    await writeFile(inputPath, pdfBuffer);

    if (await ejecutarQpdf(["--is-encrypted", inputPath], 2) === 0) {
      throw new ErrorProcesamientoPdf(
        "La carga requiere un PDF de origen sin cifrar.",
        HTTP_ENTIDAD_NO_PROCESABLE,
        "pdf_input_already_encrypted"
      );
    }
    await ejecutarQpdf([
      inputPath,
      outputPath,
      "--encrypt",
      `--user-password=${password}`,
      `--owner-password=${randomBytes(32).toString("base64url")}`,
      "--bits=256",
      "--print=low",
      "--modify=none",
      "--extract=n",
      "--",
    ]);
    return await readFile(outputPath);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

// RF-15 — Usa el PDF original como alternativa si Ghostscript no logra comprimirlo.
export async function comprimirPdfParaAlmacenamiento(pdfBuffer: Buffer) {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "gobernanza-pdf-compress-"));

  try {
    const inputPath = path.join(tempDir, `${randomUUID()}.pdf`);
    const outputPath = path.join(tempDir, `${randomUUID()}.pdf`);
    await writeFile(inputPath, pdfBuffer);

    // La compresión previa no debe quitar el cifrado de un PDF de origen.
    if (await ejecutarQpdf(["--is-encrypted", inputPath], 2) === 0) {
      return { buffer: pdfBuffer, compressed: false };
    }

    await execFileAsync(
      GHOSTSCRIPT_BIN,
      [
        "-q",
        "-dNOPAUSE",
        "-dBATCH",
        "-dSAFER",
        "-sDEVICE=pdfwrite",
        `-dCompatibilityLevel=${NIVEL_COMPATIBILIDAD_SALIDA_PDF}`,
        "-dPDFSETTINGS=/ebook",
        `-sOutputFile=${outputPath}`,
        inputPath,
      ],
      { timeout: TIEMPO_ESPERA_GHOSTSCRIPT_MS, maxBuffer: MAXIMO_BUFFER_GHOSTSCRIPT_BYTES }
    );

    const compressed = await readFile(outputPath);
    return compressed.byteLength < pdfBuffer.byteLength
      ? { buffer: compressed, compressed: true }
      : { buffer: pdfBuffer, compressed: false };
  } catch {
    // La compresión es opcional; el cifrado y la carga pueden continuar con el
    // PDF original si Ghostscript no logra reducir este archivo.
    console.warn("No se pudo comprimir el PDF; se conservará el original.");
    return { buffer: pdfBuffer, compressed: false };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

// RF-18 — Devuelve null cuando el PDF no se puede abrir con esa clave.
async function intentarReescribirPdf(inputPath: string, tempDir: string, password: string | null) {
  const outputPath = path.join(tempDir, `${randomUUID()}.pdf`);
  if (password && !esContrasenaPdfTransportable(password)) return null;
  const args = ["--decrypt", inputPath, outputPath];
  if (password) args.unshift(`--password=${password}`);

  try {
    await ejecutarQpdf(args);
    return await readFile(outputPath);
  } catch {
    return null;
  }
}

function esContrasenaPdfTransportable(contrasena: string) {
  const bytes = Buffer.from(contrasena, "utf8");
  return bytes.length <= LONGITUD_MAXIMA_CONTRASENA_PDF_BYTES &&
    bytes.toString("utf8") === contrasena &&
    !/[\0\r\n]/.test(contrasena);
}

// @- lee un argumento por línea de stdin. El proceso ni los errores del
// servicio exponen la contraseña en el comando o en archivos de opciones.
function ejecutarQpdf(argumentos: string[], codigoAdicional?: number) {
  return new Promise<number>((resolve, reject) => {
    // El ejecutable pertenece al entorno de ejecución, fuera del bundle.
    const proceso = execFile(/* turbopackIgnore: true */ QPDF_BIN, ["@-"], {
      timeout: TIEMPO_ESPERA_GHOSTSCRIPT_MS,
      maxBuffer: MAXIMO_BUFFER_GHOSTSCRIPT_BYTES,
      windowsHide: true,
    }, (error) => {
      if (!error) return resolve(0);
      if (codigoAdicional !== undefined && error.code === codigoAdicional) return resolve(codigoAdicional);
      if (error.code === "ENOENT") {
        return reject(new ErrorProcesamientoPdf(
          "El motor de protección PDF no está disponible.",
          503,
          "pdf_encryption_unavailable"
        ));
      }
      return reject(new ErrorProcesamientoPdf(
        "No se pudo procesar el PDF con el motor de protección.",
        HTTP_ENTIDAD_NO_PROCESABLE,
        "pdf_encryption_failed"
      ));
    });
    // Si el binario falta o cierra temprano, el callback informa el fallo.
    proceso.stdin?.on("error", () => {});
    proceso.stdin?.end(argumentos.join("\n") + "\n", "utf8");
  });
}

// RF-18 — Renderiza todas las páginas dentro del límite y convierte errores a un resultado controlado.
async function intentarRenderizarPdfAImagenes(pdfBuffer: Buffer, password: string | null) {
  try {
    const { createCanvas, DOMMatrix, ImageData, Path2D } = await import("@napi-rs/canvas");
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const runtimeGlobal = globalThis as unknown as Record<string, unknown>;

    runtimeGlobal.DOMMatrix ||= DOMMatrix;
    runtimeGlobal.ImageData ||= ImageData;
    runtimeGlobal.Path2D ||= Path2D;

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(pdfBuffer),
      password: password || undefined,
      cMapPacked: true,
      cMapUrl: CMAP_URL,
      standardFontDataUrl: STANDARD_FONT_DATA_URL,
    });

    try {
      const pdf = await loadingTask.promise;
      if (pdf.numPages > MAXIMO_PAGINAS_RENDERIZADO_PDF) {
        throw new ErrorProcesamientoPdf(
          `El PDF tiene ${pdf.numPages} páginas. El visor web admite hasta ${MAXIMO_PAGINAS_RENDERIZADO_PDF}.`,
          413,
          "pdf_too_many_pages"
        );
      }

      const pages = [];

      for (
        let pageNumber = PRIMER_NUMERO_PAGINA_PDF;
        pageNumber <= pdf.numPages;
        pageNumber += 1
      ) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: ESCALA_RENDERIZADO_PDF });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        const canvasContext = canvas.getContext("2d");

        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: canvasContext as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise;

        pages.push({
          pageNumber,
          buffer: Buffer.from(await canvas.encode("png")),
        });
      }

      return pages;
    } finally {
      await loadingTask.destroy();
    }
  } catch (error) {
    if (esErrorContrasenaPdf(error)) return null;
    if (error instanceof ErrorProcesamientoPdf) throw error;

    throw new ErrorProcesamientoPdf(
      "No se pudo renderizar el PDF en el servidor. Revisa que el archivo no esté corrupto " +
        "o use un cifrado no compatible.",
      HTTP_ENTIDAD_NO_PROCESABLE,
      "pdf_render_failed",
      error
    );
  }
}

// RF-18 — Reconoce exclusivamente errores de contraseña del lector PDF.
function esErrorContrasenaPdf(error: unknown) {
  return (
    error instanceof Error &&
    error.name === "PasswordException" &&
    "code" in error &&
    (error.code === CODIGO_CONTRASENA_PDF_INVALIDA || error.code === CODIGO_CONTRASENA_PDF_REQUERIDA)
  );
}

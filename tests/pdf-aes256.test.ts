import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  cifrarPdfParaAlmacenamiento,
  comprimirPdfParaAlmacenamiento,
  descifrarPdfParaVisualizacion,
  ErrorProcesamientoPdf,
  renderizarImagenesPdfParaVisualizacion,
} from "../src/lib/pdf-server";

function crearPdf() {
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 320] /Resources << >> >>",
    "<< /Title (Fixture DocuZen F15) >>",
  ];
  let pdf = "%PDF-1.7\n";
  const posiciones = objetos.map((objeto, indice) => {
    const inicio = pdf.length;
    pdf += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
    return inicio;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${posiciones.map(
    inicio => `${String(inicio).padStart(10, "0")} 00000 n \n`
  ).join("")}trailer\n<< /Size 6 /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

test("protección PDF rechaza contraseñas fuera de formato sin ejecutar el motor", async () => {
  for (const clave of ["", "a\nb", "a\0b", "á".repeat(64)]) {
    await assert.rejects(cifrarPdfParaAlmacenamiento(crearPdf(), clave), {
      code: "pdf_invalid_encryption_password",
    });
  }
});

const disponible = spawnSync(process.env.QPDF_BIN || "qpdf", ["--version"], { windowsHide: true }).status === 0;
test("QPDF produce AES-256 R6 y PDF.js abre el PDF con la clave autorizada", {
  skip: !disponible && "QPDF_BIN no disponible",
}, async () => {
  const entrada = crearPdf();
  const clave = "QA F15 áñ東";
  const candidatos = [{
    password: clave, label: "Fixture", sourceType: "DEFAULT" as const,
    policyId: null, policyType: null, priority: 0,
  }];
  const [primero, segundo] = await Promise.all([
    cifrarPdfParaAlmacenamiento(entrada, clave),
    cifrarPdfParaAlmacenamiento(entrada, clave),
  ]);
  assert.match(primero.toString("latin1"), /\/AESV3\b/);
  assert.match(primero.toString("latin1"), /\/R\s+6\b/);
  assert.match(primero.toString("latin1"), /\/Length\s+256\b/);
  assert.notDeepEqual(primero, segundo);
  await assert.rejects(renderizarImagenesPdfParaVisualizacion(primero, [
    { ...candidatos[0], password: "incorrecta" },
  ]), { code: "pdf_password_not_authorized" });
  const vista = await renderizarImagenesPdfParaVisualizacion(primero, candidatos);
  assert.equal(vista.pages.length, 2);
  assert.deepEqual(vista.pages.map(pagina => pagina.pageNumber), [1, 2]);
  const descifrado = await descifrarPdfParaVisualizacion(primero, candidatos);
  assert.match(descifrado.buffer.toString("latin1"), /Fixture DocuZen F15/);
  assert.deepEqual(await comprimirPdfParaAlmacenamiento(primero), { buffer: primero, compressed: false });
  await assert.rejects(cifrarPdfParaAlmacenamiento(primero, clave), { code: "pdf_input_already_encrypted" });
  await assert.rejects(cifrarPdfParaAlmacenamiento(Buffer.from("%PDF roto"), clave), (error: unknown) =>
    error instanceof ErrorProcesamientoPdf && error.code === "pdf_encryption_failed" &&
    !error.message.includes(clave) && error.cause === undefined
  );
});

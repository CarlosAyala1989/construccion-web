/** Codifica una celda CSV y neutraliza valores interpretables como f\u00f3rmulas. */
export function codificarCeldaCsv(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Construye un CSV seguro para hojas de c\u00e1lculo. */
export function construirCsv(rows: unknown[][]) {
  return rows.map(row => row.map(codificarCeldaCsv).join(",")).join("\n");
}

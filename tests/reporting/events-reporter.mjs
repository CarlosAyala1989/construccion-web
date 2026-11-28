// Eventos del ejecutor nativo: no se deducen los resultados del texto de consola.
export default async function* reportEvents(source) {
  for await (const { type, data } of source) {
    if (type === "test:summary") {
      yield `${JSON.stringify({ type, counts: data.counts, durationMilliseconds: data.duration_ms, success: data.success })}\n`;
    } else if (["test:pass", "test:fail"].includes(type) && data.details?.type !== "suite") {
      yield `${JSON.stringify({ type, name: data.name, durationMilliseconds: data.details?.duration_ms ?? null,
        status: data.skip ? "skipped" : data.todo ? "todo" : type === "test:pass" ? "passed" : "failed",
        error: data.details?.error?.cause?.message || data.details?.error?.message || null })}\n`;
    }
  }
}

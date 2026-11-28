import { arch, cpus, platform, release } from "node:os";

export const resourceScope = "Tiempo y CPU de la ejecución completa, incluido el arranque y los descendientes esperados. RSS es el máximo de un proceso, no la suma simultánea del árbol. I/O expresa operaciones de bloque, no bytes. N/D significa que la plataforma no ofrece esa medición.";

export function environmentInfo() {
  return { runtime: process.version, platform: platform(), release: release(), architecture: arch(), logicalCpus: cpus().length, cpuModel: cpus()[0]?.model ?? null };
}

export function parseEvents(text) {
  const events = text.trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const summary = events.filter(event => event.type === "test:summary").at(-1);
  return {
    cases: events.filter(event => event.type !== "test:summary"),
    counts: summary?.counts ?? { tests: 0, passed: 0, failed: 0, skipped: 0, cancelled: 0, todo: 0 },
    engineMilliseconds: summary?.durationMilliseconds ?? null,
    successful: summary?.success === true && summary.counts.tests > 0 && summary.counts.passed > 0,
  };
}

export function reportJunit(report) {
  const xml = value => [...String(value ?? "")].filter(character => character.charCodeAt(0) >= 32 || [9, 10, 13].includes(character.charCodeAt(0))).join("").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const cases = report.cases.length ? report.cases : [{ name: "inicio del motor", status: "failed", error: report.error || "El motor no ejecutó ningún caso.", durationMilliseconds: 0 }];
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<testsuites><testsuite name="${xml(report.context.id)}" tests="${cases.length}" failures="${cases.filter(item => item.status === "failed").length}" skipped="${cases.filter(item => ["skipped", "todo"].includes(item.status)).length}" time="${report.metrics.wallMilliseconds / 1000}">` +
    cases.map(item => `<testcase name="${xml(item.name)}" classname="${xml(report.context.requirementId)}" time="${(item.durationMilliseconds || 0) / 1000}">` +
      (item.status === "failed" ? `<failure>${xml(item.error || "Comprobación fallida")}</failure>` : ["skipped", "todo"].includes(item.status) ? "<skipped/>" : "") + "</testcase>").join("") +
    "</testsuite></testsuites>\n";
}

const decimal = value => value === null || value === undefined ? "N/D" : Number(value).toFixed(2);
const safe = value => String(value).replaceAll("|", "\\|").replaceAll("\n", " ");

export function contextText(context) {
  return `\n=== ${context.requirementId} · ${context.categoryLabel} · ${context.application} ===\n` +
    `Requerimiento: ${context.title}\nObjetivo: ${context.requirement}\nPreparación: ${context.preparation}\nQué hace: ${context.scenario}\n` +
    `Comprobaciones:\n${context.checks.map(check => `  - ${check}`).join("\n")}\nPor qué importa: ${context.importance}\nAlcance: ${context.scope}\n\n`;
}

export function reportMarkdown(report) {
  const { context, metrics: m, counts: c } = report;
  const rows = [
    ["Resultado", report.status === "passed" ? "APROBADA" : "FALLIDA"],
    ["Casos / aprobados / fallidos / omitidos", `${c.tests} / ${c.passed} / ${c.failed} / ${c.skipped}`],
    ["Aprobación", `${decimal(m.passPercentage)} %`],
    ["Tiempo total (incluye arranque)", `${decimal(m.wallMilliseconds)} ms`],
    ["Tiempo informado por el motor", `${decimal(m.engineMilliseconds)} ms`],
    ["CPU usuario / sistema", `${decimal(m.cpuUserMilliseconds)} / ${decimal(m.cpuSystemMilliseconds)} ms`],
    ["CPU media (un núcleo = 100 %)", `${decimal(m.cpuPercent)} %`],
    ["Pico RSS de un proceso", `${decimal(m.maxRssMiB)} MiB`],
    ["I/O: entradas / salidas de bloque", `${m.blockInputs ?? "N/D"} / ${m.blockOutputs ?? "N/D"}`],
    ["Cambios de contexto voluntarios / involuntarios", `${m.voluntaryContextSwitches ?? "N/D"} / ${m.involuntaryContextSwitches ?? "N/D"}`],
    ["Fallos de página mayores / menores", `${m.majorPageFaults ?? "N/D"} / ${m.minorPageFaults ?? "N/D"}`],
    ["Salida de pruebas capturada", `${m.outputBytes} bytes`], ["Código de salida", report.exitCode],
  ];
  if (report.error) rows.push(["Diagnóstico del lanzador", report.error]);
  if (m.unitsPerSecond !== null) rows.push(["Unidades sintéticas por segundo (incluye arranque)", `${decimal(m.unitsPerSecond)} ${context.workload.unit}/s`]);
  return `# ${context.requirementId} — ${context.categoryLabel} (${context.application})\n\n**${context.title}**\n\n${context.requirement}\n\n` +
    `## Contexto\n\n- Preparación: ${context.preparation}\n- Ejecución: ${context.scenario}\n- Importancia: ${context.importance}\n- Alcance: ${context.scope}\n\n` +
    `## Resultado y métricas\n\n| Medida | Valor |\n|---|---|\n${rows.map(([key, value]) => `| ${safe(key)} | ${safe(value)} |`).join("\n")}\n\n` +
    `Método: ${report.measurement}. ${resourceScope}\n\n## Casos ejecutados\n\n| Caso | Estado | Tiempo |\n|---|---|---|\n` +
    `${report.cases.map(item => `| ${safe(item.name)} | ${item.status} | ${decimal(item.durationMilliseconds)} ms |`).join("\n")}\n\n` +
    `Entorno: ${report.environment.runtime}; ${report.environment.platform} ${report.environment.release}; ${report.environment.architecture}; ${report.environment.logicalCpus} CPU lógicas.\n\nInicio: ${report.startedAt}. Fin: ${report.finishedAt}.\n`;
}

export function terminalSummary(report) {
  const { metrics: m, counts: c } = report;
  return `\n=== RESULTADO Y MÉTRICAS · ${report.context.id} ===\n` +
    `Estado: ${report.status === "passed" ? "APROBADA" : "FALLIDA"} | Casos: ${c.tests} | Aprobados: ${c.passed} | Fallidos: ${c.failed} | Omitidos: ${c.skipped}\n` +
    `Tiempo total: ${decimal(m.wallMilliseconds)} ms | Motor: ${decimal(m.engineMilliseconds)} ms | Aprobación: ${decimal(m.passPercentage)} %\n` +
    `CPU usuario: ${decimal(m.cpuUserMilliseconds)} ms | CPU sistema: ${decimal(m.cpuSystemMilliseconds)} ms | CPU media: ${decimal(m.cpuPercent)} %\n` +
    `Pico RSS de un proceso: ${decimal(m.maxRssMiB)} MiB | I/O bloques entrada/salida: ${m.blockInputs ?? "N/D"}/${m.blockOutputs ?? "N/D"}\n` +
    `Cambios de contexto voluntarios/involuntarios: ${m.voluntaryContextSwitches ?? "N/D"}/${m.involuntaryContextSwitches ?? "N/D"} | Fallos de página mayores/menores: ${m.majorPageFaults ?? "N/D"}/${m.minorPageFaults ?? "N/D"}\n` +
    `${resourceScope}\nReportes: ${report.reportPrefix}.{json,md,junit.xml,log}\n`;
}

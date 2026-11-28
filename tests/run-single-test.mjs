import { existsSync, closeSync, openSync, writeSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { contextText, environmentInfo, parseEvents, reportJunit, reportMarkdown, resourceScope, terminalSummary } from "./reporting/report.mjs";

const testsDirectory = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = resolve(testsDirectory, "..");
const requestedTest = process.argv[2];
if (!requestedTest || process.argv.length !== 3) {
  process.stderr.write("Uso: npm test -- tests/<archivo>.test.ts\n");
  process.exit(2);
}
const testPath = resolve(projectRoot, requestedTest);
const pathFromTests = relative(testsDirectory, testPath);
if (!requestedTest.endsWith(".test.ts") || pathFromTests === ".." || pathFromTests.startsWith(`..${sep}`) || isAbsolute(pathFromTests) || !existsSync(testPath)) {
  process.stderr.write("Indica un único archivo .test.ts existente dentro de tests/.\n");
  process.exit(2);
}
const manifest = JSON.parse(await readFile(resolve(testsDirectory, "rf-context.json"), "utf8"));
const context = manifest.tests[pathFromTests];
if (!context) {
  process.stderr.write("El archivo no tiene contexto registrado en tests/rf-context.json. No se ejecutó ninguna prueba.\n");
  process.exit(2);
}
const reportDirectory = resolve(projectRoot, process.env.RF_RESULTS_DIR || "test-results");
await mkdir(reportDirectory, { recursive: true });
const reportPrefix = resolve(reportDirectory, context.id);
const temporaryDirectory = await mkdtemp(resolve(tmpdir(), "docuzen-web-metrics-"));
const resourcePath = resolve(temporaryDirectory, "resources.json");
const eventPath = resolve(temporaryDirectory, "events.jsonl");
const log = openSync(`${reportPrefix}.log`, "w");
const header = contextText(context);
process.stdout.write(header);
writeSync(log, header);
const startedAt = new Date().toISOString();
const started = performance.now();
const tsxPath = resolve(projectRoot, "node_modules", "tsx", "dist", "cli.mjs");
let executable = process.execPath;
let args = [tsxPath, "--test", "--test-reporter=tap", `--test-reporter=${resolve(testsDirectory, "reporting/events-reporter.mjs")}`,
  "--test-reporter-destination=stdout", `--test-reporter-destination=${eventPath}`, testPath];
const measured = process.platform === "linux" && existsSync("/usr/bin/time");
if (measured) {
  const format = '{"cpuUserMilliseconds":%U,"cpuSystemMilliseconds":%S,"maxRssKiB":%M,"blockInputs":%I,"blockOutputs":%O,"voluntaryContextSwitches":%w,"involuntaryContextSwitches":%c,"majorPageFaults":%F,"minorPageFaults":%R}';
  args = ["--quiet", "--format", format, "--output", resourcePath, executable, ...args];
  executable = "/usr/bin/time";
}
let outputBytes = 0;
let executionError = null;
try {
  const execution = await new Promise(resolveExecution => {
    const environment = { ...process.env, LC_ALL: "C" };
    delete environment.NODE_TEST_CONTEXT;
    const child = spawn(executable, args, { cwd: projectRoot, env: environment, stdio: ["ignore", "pipe", "pipe"] });
    for (const [source, destination] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      source.on("data", chunk => { outputBytes += chunk.length; writeSync(log, chunk); destination.write(chunk); });
    }
    child.on("error", error => { executionError = error.message; });
    child.on("close", (code, signal) => resolveExecution({ code, signal }));
  });
  const wallMilliseconds = performance.now() - started;
  let parsed;
  try { parsed = parseEvents(await readFile(eventPath, "utf8")); }
  catch (error) {
    executionError ||= `No se pudo leer el resultado del motor: ${error.message}`;
    parsed = { counts: { tests: 0, passed: 0, failed: 0, skipped: 0, cancelled: 0, todo: 0 }, cases: [], engineMilliseconds: null, successful: false };
  }
  let resources = {};
  try {
    resources = JSON.parse(await readFile(resourcePath, "utf8"));
    resources.cpuUserMilliseconds *= 1000;
    resources.cpuSystemMilliseconds *= 1000;
  } catch { /* Sin GNU time se informa N/D, no se inventan ceros. */ }
  const resourceValue = key => resources[key] ?? null;
  const cpuTotal = resources.cpuUserMilliseconds === undefined ? null : resources.cpuUserMilliseconds + resources.cpuSystemMilliseconds;
  const metrics = {
    wallMilliseconds, engineMilliseconds: parsed.engineMilliseconds,
    cpuUserMilliseconds: resourceValue("cpuUserMilliseconds"), cpuSystemMilliseconds: resourceValue("cpuSystemMilliseconds"),
    cpuPercent: cpuTotal === null ? null : cpuTotal / wallMilliseconds * 100,
    maxRssMiB: resources.maxRssKiB === undefined ? null : resources.maxRssKiB / 1024,
    blockInputs: resourceValue("blockInputs"), blockOutputs: resourceValue("blockOutputs"),
    voluntaryContextSwitches: resourceValue("voluntaryContextSwitches"), involuntaryContextSwitches: resourceValue("involuntaryContextSwitches"),
    majorPageFaults: resourceValue("majorPageFaults"), minorPageFaults: resourceValue("minorPageFaults"), outputBytes,
    passPercentage: parsed.counts.tests ? parsed.counts.passed / parsed.counts.tests * 100 : 0,
    unitsPerSecond: context.workload ? context.workload.amount / (wallMilliseconds / 1000) : null,
  };
  const passed = execution.code === 0 && parsed.successful && !executionError;
  if (!passed && parsed.counts.passed === 0 && parsed.counts.failed === 0) executionError ||= "No se ejecutó ningún caso aprobado; una categoría vacía u omitida por completo no acredita el requisito.";
  const report = {
    schemaVersion: 1, context, status: passed ? "passed" : "failed", exitCode: passed ? 0 : execution.code || 1, signal: execution.signal,
    startedAt, finishedAt: new Date().toISOString(), counts: parsed.counts, cases: parsed.cases, metrics,
    measurement: resources.maxRssKiB === undefined ? "recursos no disponibles" : "GNU time / wait4",
    resourceScope, environment: environmentInfo(), reportPrefix: relative(projectRoot, reportPrefix), error: executionError,
  };
  await writeFile(`${reportPrefix}.json`, `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(`${reportPrefix}.md`, reportMarkdown(report));
  await writeFile(`${reportPrefix}.junit.xml`, reportJunit(report));
  const footer = terminalSummary(report) + `@@RF_REPORT ${JSON.stringify(report)}\n`;
  process.stdout.write(footer);
  writeSync(log, footer);
  process.exitCode = report.exitCode;
} finally {
  closeSync(log);
  await rm(temporaryDirectory, { recursive: true, force: true });
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, mkdir, copyFile, symlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEvents } from "./report.mjs";

const execute = promisify(execFile);
const directory = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(directory, "../..");

test("los conteos proceden del resumen nativo final y no de mensajes impresos", () => {
  const data = [
    { type: "test:pass", name: "primero", status: "passed", durationMilliseconds: 2 },
    { type: "test:summary", counts: { tests: 1, passed: 1 }, success: true },
    { type: "test:summary", counts: { tests: 2, passed: 1, failed: 1 }, success: false },
  ].map(event => JSON.stringify(event)).join("\n");
  assert.equal(parseEvents(data).counts.failed, 1);
  assert.equal(parseEvents(data).successful, false);
  assert.equal(parseEvents("").successful, false);
  assert.equal(parseEvents(JSON.stringify({ type: "test:summary", counts: { tests: 1, passed: 0, skipped: 1 }, success: true })).successful, false);
});

test("un fallo real mantiene código no cero y produce contexto, JSON, Markdown, JUnit y log", async context => {
  const temporary = await mkdtemp(path.join(tmpdir(), "rf-web-reporter-test-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  await mkdir(path.join(temporary, "tests/reporting"), { recursive: true });
  await copyFile(path.join(project, "tests/run-single-test.mjs"), path.join(temporary, "tests/run-single-test.mjs"));
  for (const name of ["report.mjs", "events-reporter.mjs"]) await copyFile(path.join(directory, name), path.join(temporary, "tests/reporting", name));
  await symlink(path.join(project, "node_modules"), path.join(temporary, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  const file = "rf99-reporter.unit.test.ts";
  const original = JSON.parse(await readFile(path.join(project, "tests/rf-context.json"), "utf8"));
  const metadata = { ...Object.values(original.tests)[0], id: "rf99-unit", file };
  await writeFile(path.join(temporary, "tests/rf-context.json"), JSON.stringify({ tests: { [file]: metadata } }));
  await writeFile(path.join(temporary, "tests", file), 'import { test } from "node:test"; import assert from "node:assert/strict"; test("fallo <real>",()=>assert.equal(1,2)); test.skip("omitido",()=>{});');
  let execution;
  try { await execute(process.execPath, ["tests/run-single-test.mjs", `tests/${file}`], { cwd: temporary }); }
  catch (error) { execution = error; }
  assert.equal(execution?.code, 1);
  const prefix = path.join(temporary, "test-results/rf99-unit");
  const report = JSON.parse(await readFile(`${prefix}.json`, "utf8"));
  assert.equal(report.status, "failed");
  assert.equal(report.counts.tests, 2, execution.stdout + execution.stderr);
  assert.equal(report.counts.failed, 1);
  assert.equal(report.counts.skipped, 1);
  assert.equal(report.cases.length, 2);
  assert.ok(report.metrics.wallMilliseconds > 0);
  if (process.platform === "linux") assert.ok(report.metrics.maxRssMiB > 0);
  assert.match(await readFile(`${prefix}.md`, "utf8"), /CPU usuario/);
  assert.match(await readFile(`${prefix}.junit.xml`, "utf8"), /fallo &lt;real&gt;/);
  assert.match(await readFile(`${prefix}.junit.xml`, "utf8"), /<failure>/);
  assert.match(await readFile(`${prefix}.log`, "utf8"), /Por qué importa:/);
  assert.match(execution.stdout, /@@RF_REPORT /);
});

test("el lanzador rechaza ejecutar varios archivos en una solicitud", async () => {
  await assert.rejects(execute(process.execPath, ["tests/run-single-test.mjs", "tests/rf02-user-status.unit.test.ts", "tests/rf14-local-file-collision.unit.test.ts"], { cwd: project }), error => error.code === 2);
});

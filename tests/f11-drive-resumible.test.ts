import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { subirPdfDriveReanudable } from "../src/lib/google-drive";

const originalFetch = globalThis.fetch;
const CHUNK = 8 * 1024 * 1024;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function response(status: number, body?: object, headers?: Record<string, string>) {
  return new Response(body ? JSON.stringify(body) : null, {
    status,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
  });
}

test("F11 Drive envía fragmentos y continúa desde Range en HTTP 308", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const responses = [
    response(200, undefined, { Location: "https://upload.invalid/session-secret" }),
    response(308, undefined, { Range: `bytes=0-${CHUNK - 1}` }),
    response(200, { id: "drive-1", name: "archivo.pdf" }),
  ];
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), init });
    return responses.shift()!;
  }) as typeof fetch;

  const result = await subirPdfDriveReanudable(
    "folder-qa",
    "archivo.pdf",
    Buffer.alloc(CHUNK + 4, 1),
    "a".repeat(64),
    "access-token",
  );

  assert.equal(result.id, "drive-1");
  assert.equal((calls[1].init?.headers as Record<string, string>)["Content-Range"], `bytes 0-${CHUNK - 1}/${CHUNK + 4}`);
  assert.equal((calls[2].init?.headers as Record<string, string>)["Content-Range"], `bytes ${CHUNK}-${CHUNK + 3}/${CHUNK + 4}`);
});

test("F11 Drive consulta el offset después de una interrupción incierta", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let call = 0;
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), init });
    call += 1;
    if (call === 1) return response(200, undefined, { Location: "https://upload.invalid/session-secret" });
    if (call === 2) throw new Error("network interrupted");
    if (call === 3) return response(308, undefined, { Range: `bytes=0-${CHUNK - 1}` });
    return response(200, { id: "drive-recovered", name: "archivo.pdf" });
  }) as typeof fetch;

  const result = await subirPdfDriveReanudable(
    "folder-qa",
    "archivo.pdf",
    Buffer.alloc(CHUNK + 4, 2),
    "b".repeat(64),
    "access-token",
  );

  assert.equal(result.id, "drive-recovered");
  assert.equal((calls[2].init?.headers as Record<string, string>)["Content-Range"], `bytes */${CHUNK + 4}`);
  assert.equal((calls[3].init?.headers as Record<string, string>)["Content-Range"], `bytes ${CHUNK}-${CHUNK + 3}/${CHUNK + 4}`);
});

test("F11 Drive reinicia una sola sesión caducada sin exponer su URL", async () => {
  const calls: string[] = [];
  const responses = [
    response(200, undefined, { Location: "https://upload.invalid/old-secret" }),
    response(410),
    response(200, undefined, { Location: "https://upload.invalid/new-secret" }),
    response(200, { id: "drive-restarted", name: "archivo.pdf" }),
  ];
  globalThis.fetch = (async input => {
    calls.push(String(input));
    return responses.shift()!;
  }) as typeof fetch;

  const result = await subirPdfDriveReanudable(
    "folder-qa",
    "archivo.pdf",
    Buffer.alloc(16, 3),
    "c".repeat(64),
    "access-token",
  );

  assert.equal(result.id, "drive-restarted");
  assert.equal(calls.filter(url => url.includes("uploadType=resumable")).length, 2);
  assert.equal(JSON.stringify(result).includes("upload.invalid"), false);
});

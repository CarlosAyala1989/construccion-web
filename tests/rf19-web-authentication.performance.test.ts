import assert from "node:assert/strict";
import { test } from "node:test";
import { generate } from "otplib";
import { verifyTotpCode } from "../src/lib/totp";
import { TOTP_SECRET } from "./rf-web.fixtures";

test("rendimiento valida cien codigos TOTP reales con tiempo fijo", async context => {
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2026-06-01T12:00:00Z") });
  const code = await generate({ secret: TOTP_SECRET });
  const started = performance.now();
  for (let index = 0; index < 100; index += 1) {
    assert.equal(await verifyTotpCode(TOTP_SECRET, code), true);
  }
  assert.ok(performance.now() - started < 5000);
});

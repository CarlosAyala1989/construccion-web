import assert from "node:assert/strict";
import { test } from "node:test";
import { generate } from "otplib";
import { verifyRecaptchaToken } from "../src/lib/recaptcha";
import { verifyTotpCode } from "../src/lib/totp";
import { setEnvironment, TOTP_SECRET } from "./rf-web.fixtures";

test("integracion envia CAPTCHA al verificador y valida TOTP real con reloj controlado", async context => {
  setEnvironment(context, "RECAPTCHA_SECRET_KEY", "secreto-sintetico");
  context.mock.method(globalThis, "fetch", async (input: string | URL | Request, options?: RequestInit) => {
    assert.equal(String(input), "https://www.google.com/recaptcha/api/siteverify");
    const body = new URLSearchParams(String(options?.body));
    assert.equal(body.get("secret"), "secreto-sintetico");
    assert.equal(body.get("response"), "respuesta-captcha");
    assert.equal(options?.method, "POST");
    return Response.json({ success: true });
  });
  assert.equal((await verifyRecaptchaToken("respuesta-captcha")).ok, true);
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2026-06-01T12:00:00Z") });
  const code = await generate({ secret: TOTP_SECRET });
  assert.equal(await verifyTotpCode(TOTP_SECRET, ` ${code.slice(0, 3)} ${code.slice(3)} `), true);
  const expired = await generate({ secret: TOTP_SECRET, epoch: Date.now() / 1000 - 120 });
  assert.equal(await verifyTotpCode(TOTP_SECRET, expired), false);
});

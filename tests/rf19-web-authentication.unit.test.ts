import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyRecaptchaToken } from "../src/lib/recaptcha";
import { verifyTotpCode } from "../src/lib/totp";
import { setEnvironment, TOTP_SECRET } from "./rf-web.fixtures";

test("unitaria rechaza CAPTCHA sin configurar y TOTP malformados", async context => {
  setEnvironment(context, "RECAPTCHA_SECRET_KEY", undefined);
  const fetch = context.mock.method(globalThis, "fetch", async () => { throw new Error("No debe acceder a red"); });
  assert.equal((await verifyRecaptchaToken("token")).ok, false);
  setEnvironment(context, "RECAPTCHA_SECRET_KEY", "secreto-sintetico");
  assert.equal((await verifyRecaptchaToken("")).ok, false);
  assert.equal(fetch.mock.callCount(), 0);
  for (const code of ["", "12345", "abcdef", "1234567"]) {
    assert.equal(await verifyTotpCode(TOTP_SECRET, code), false);
  }
});

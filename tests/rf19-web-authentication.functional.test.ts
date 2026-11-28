import assert from "node:assert/strict";
import { test } from "node:test";
import { generate } from "otplib";
import { allowCaptcha, authorize, setEnvironment, TEST_PASSWORD, TOTP_SECRET, webFixture } from "./rf-web.fixtures";

test("funcional login exige CAPTCHA password y TOTP activado sin devolver secretos", async context => {
  const fixture = await webFixture(context);
  allowCaptcha(context);
  setEnvironment(context, "AUTHENTICATOR_REQUIRED", "false");
  fixture.user.twoFactorEnabled = true;
  fixture.user.twoFactorSecret = TOTP_SECRET;
  const credentials = { email: fixture.user.email, password: TEST_PASSWORD, captchaToken: "captcha-sintetico" };
  await assert.rejects(authorize(credentials), /Authenticator/);
  await assert.rejects(authorize({ ...credentials, password: "incorrecta" }), /Contraseña/);
  const user = await authorize({ ...credentials, totpCode: await generate({ secret: TOTP_SECRET }) });
  assert.equal(user?.id, fixture.user.id);
  assert.equal("password" in user!, false);
  assert.equal("twoFactorSecret" in user!, false);
});

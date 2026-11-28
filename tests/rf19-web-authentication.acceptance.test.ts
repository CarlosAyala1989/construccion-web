import assert from "node:assert/strict";
import { test } from "node:test";
import { prisma } from "../src/lib/prisma";
import { allowCaptcha, authorize, replaceMethod, setEnvironment, TEST_PASSWORD, webFixture } from "./rf-web.fixtures";

test("aceptacion CAPTCHA invalido falla antes de consultar cuenta y politica exige Authenticator", async context => {
  const fixture = await webFixture(context);
  const fetch = allowCaptcha(context);
  const findUser = replaceMethod(context, prisma.user, "findUnique", async () => fixture.user);
  const credentials = { email: fixture.user.email, password: TEST_PASSWORD, captchaToken: "captcha-sintetico" };
  fetch.mock.mockImplementation(async () => Response.json({ success: false }));
  await assert.rejects(authorize(credentials), /CAPTCHA/);
  assert.equal(findUser.mock.callCount(), 0);
  fetch.mock.mockImplementation(async () => { throw new Error("Sin conexión"); });
  await assert.rejects(authorize(credentials), /CAPTCHA/);
  assert.equal(findUser.mock.callCount(), 0);
  fetch.mock.mockImplementation(async () => Response.json({ success: true }));
  setEnvironment(context, "AUTHENTICATOR_REQUIRED", "true");
  await assert.rejects(authorize(credentials), /obligatorio/);
  setEnvironment(context, "AUTHENTICATOR_REQUIRED", "false");
  assert.equal((await authorize(credentials))?.id, fixture.user.id);
  fixture.user.isActive = false;
  await assert.rejects(authorize(credentials), /desactivada/);
});

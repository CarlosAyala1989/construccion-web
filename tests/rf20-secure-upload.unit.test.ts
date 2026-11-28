import assert from "node:assert/strict";
import { test } from "node:test";
import { getUploadCredentialForUser } from "../src/lib/document-access";
import { webFixture, TEST_PASSWORD } from "./rf-web.fixtures";

test("unitaria elige clave base y rechaza claves o grants no autorizados", async context => {
  const fixture = await webFixture(context);
  const credential = await getUploadCredentialForUser(fixture.user, fixture.workspace, null);
  assert.equal(credential?.password, TEST_PASSWORD);
  assert.equal(credential?.sourceType, "DEFAULT");
  assert.equal(await getUploadCredentialForUser(fixture.user, fixture.workspace, "POLICY:otro:inexistente"), null);
  fixture.user.documentAccessMode = "PASSWORD_SCOPED";
  assert.equal(await getUploadCredentialForUser(fixture.user, fixture.workspace, null), null);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAccountStatusPayload } from "../src/lib/user-status";

test("unitaria valida el cuerpo y solo admite un booleano isActive", () => {
  assert.deepEqual(parseAccountStatusPayload({ isActive: false }), {
    ok: true,
    value: { isActive: false },
  });
  assert.equal(parseAccountStatusPayload({ isActive: "false" }).ok, false);
  assert.equal(parseAccountStatusPayload({ isActive: false, name: "Otro" }).ok, false);
  assert.equal(parseAccountStatusPayload(null).ok, false);
});

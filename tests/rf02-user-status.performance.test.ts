import assert from "node:assert/strict";
import { test } from "node:test";
import { changeUserAccountStatus } from "../src/lib/user-status";
import {
  createTransactionFixture,
  createUser,
  replacePrismaTransaction,
} from "./rf02-user-status.fixtures";

test("rendimiento procesa doscientas cincuenta transiciones simuladas", async () => {
  const transitionCount = 250;
  const fixture = createTransactionFixture(
    Array.from({ length: transitionCount }, (_, index) => createUser(`usuario-${index}`)),
  );
  const restoreTransaction = replacePrismaTransaction(fixture.transaction);
  const startedAt = performance.now();

  try {
    for (let index = 0; index < transitionCount; index += 1) {
      await changeUserAccountStatus({
        actorUserId: "admin-1",
        actorUserName: "Administración",
        targetUserId: `usuario-${index}`,
        requestedIsActive: false,
      });
    }

    const elapsedMilliseconds = performance.now() - startedAt;
    assert.equal(fixture.auditEntries.length, transitionCount);
    assert.ok(elapsedMilliseconds < 5000);
  } finally {
    restoreTransaction();
  }
});

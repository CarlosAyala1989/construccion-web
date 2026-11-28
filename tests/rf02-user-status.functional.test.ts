import assert from "node:assert/strict";
import { test } from "node:test";
import { changeUserAccountStatus } from "../src/lib/user-status";
import {
  createTransactionFixture,
  createUser,
  replacePrismaTransaction,
} from "./rf02-user-status.fixtures";

test("funcional no registra una transicion cuando la cuenta ya esta desactivada", async () => {
  const fixture = createTransactionFixture([{ ...createUser("usuario-2"), isActive: false }]);
  const restoreTransaction = replacePrismaTransaction(fixture.transaction);

  try {
    const result = await changeUserAccountStatus({
      actorUserId: "admin-1",
      actorUserName: "Administración",
      targetUserId: "usuario-2",
      requestedIsActive: false,
    });

    assert.equal(result.changed, false);
    assert.match(result.message, /ya se encontraba desactivada/);
    assert.equal(fixture.auditEntries.length, 0);
  } finally {
    restoreTransaction();
  }
});

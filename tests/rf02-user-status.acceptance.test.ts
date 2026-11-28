import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeUserAccountStatus,
  getAccountStatusAuditAction,
  getAccountStatusMessage,
} from "../src/lib/user-status";
import {
  createTransactionFixture,
  createUser,
  replacePrismaTransaction,
} from "./rf02-user-status.fixtures";

test("aceptacion permite reactivar la misma identidad y preserva ambas auditorias", async () => {
  const fixture = createTransactionFixture([createUser("usuario-3")]);
  const restoreTransaction = replacePrismaTransaction(fixture.transaction);

  try {
    const deactivated = await changeUserAccountStatus({
      actorUserId: "admin-1",
      actorUserName: "Administración",
      targetUserId: "usuario-3",
      requestedIsActive: false,
    });
    const reactivated = await changeUserAccountStatus({
      actorUserId: "admin-1",
      actorUserName: "Administración",
      targetUserId: "usuario-3",
      requestedIsActive: true,
    });

    assert.equal(deactivated.user.id, reactivated.user.id);
    assert.equal(fixture.users.size, 1);
    assert.equal(fixture.users.get("usuario-3")?.isActive, true);
    assert.deepEqual(
      fixture.auditEntries.map(entry => entry.action),
      [getAccountStatusAuditAction(false), getAccountStatusAuditAction(true)],
    );
    assert.match(getAccountStatusMessage(reactivated.user, true), /reactivada correctamente/);
  } finally {
    restoreTransaction();
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AccountStatusError,
  changeUserAccountStatus,
} from "../src/lib/user-status";
import {
  createTransactionFixture,
  createUser,
  replacePrismaTransaction,
} from "./rf02-user-status.fixtures";

test("integracion conserva la cuenta y audita la desactivacion", async () => {
  const fixture = createTransactionFixture([createUser("usuario-1")]);
  const restoreTransaction = replacePrismaTransaction(fixture.transaction);

  try {
    const result = await changeUserAccountStatus({
      actorUserId: "admin-1",
      actorUserName: "Administración",
      targetUserId: "usuario-1",
      requestedIsActive: false,
    });

    assert.equal(result.changed, true);
    assert.equal(result.user.isActive, false);
    assert.equal(fixture.users.get("usuario-1")?.id, "usuario-1");
    assert.equal(fixture.auditEntries.length, 1);
    assert.equal(fixture.auditEntries[0].action, "USER_DEACTIVATED");
  } finally {
    restoreTransaction();
  }
});

test("integracion rechaza cambios de estado para cuentas administradoras", async () => {
  const fixture = createTransactionFixture([createUser("admin-2", "ADMIN")]);
  const restoreTransaction = replacePrismaTransaction(fixture.transaction);

  try {
    await assert.rejects(
      changeUserAccountStatus({
        actorUserId: "admin-1",
        actorUserName: "Administración",
        targetUserId: "admin-2",
        requestedIsActive: false,
      }),
      error => error instanceof AccountStatusError && error.httpStatus === 400,
    );
    assert.equal(fixture.users.get("admin-2")?.isActive, true);
    assert.equal(fixture.auditEntries.length, 0);
  } finally {
    restoreTransaction();
  }
});

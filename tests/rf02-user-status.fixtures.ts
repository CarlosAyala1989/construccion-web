import { prisma } from "../src/lib/prisma";

export type TestUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
};

type TestTransaction = {
  user: {
    findUnique: (args: { where: { id: string } }) => Promise<TestUser | null>;
    update: (args: { where: { id: string }; data: { isActive: boolean } }) => Promise<TestUser>;
  };
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<void>;
  };
};

export function createTransactionFixture(initialUsers: TestUser[]) {
  const users = new Map(initialUsers.map(user => [user.id, { ...user }]));
  const auditEntries: Array<Record<string, unknown>> = [];
  const transaction: TestTransaction = {
    user: {
      findUnique: async ({ where }) => users.get(where.id) ?? null,
      update: async ({ where, data }) => {
        const currentUser = users.get(where.id);
        if (!currentUser) throw new Error("El usuario de prueba no existe.");

        const updatedUser = { ...currentUser, isActive: data.isActive };
        users.set(where.id, updatedUser);
        return updatedUser;
      },
    },
    auditLog: {
      create: async ({ data }) => {
        auditEntries.push(data);
      },
    },
  };

  return { users, auditEntries, transaction };
}

export function replacePrismaTransaction(transaction: TestTransaction) {
  const client = prisma as unknown as {
    $transaction: (callback: (transaction: TestTransaction) => Promise<unknown>) => Promise<unknown>;
  };
  const originalTransaction = client.$transaction;
  client.$transaction = callback => callback(transaction);

  return () => {
    client.$transaction = originalTransaction;
  };
}

export function createUser(id: string, role = "EMPLOYEE"): TestUser {
  return {
    id,
    name: "Operador de prueba",
    email: `${id}@example.test`,
    role,
    isActive: true,
  };
}


import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

// Listar contas com saldo atualizado
export async function getAccounts(userId: string) {
  const accounts = await prisma.account.findMany({
    where: { userId },
    include: {
      ledgerEntries: {
        select: {
          type: true,
          amount: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  return accounts.map((account) => {
    let balance = new Prisma.Decimal(0);

    for (const entry of account.ledgerEntries) {
      if (entry.type === "CREDIT") {
        balance = balance.plus(entry.amount);
      }

      if (entry.type === "DEBIT") {
        balance = balance.minus(entry.amount);
      }
    }

    const { ledgerEntries, ...accountData } = account;

    return {
      ...accountData,
      balance: balance.toFixed(2)
    };
  });
}

// Criar conta
export async function createAccount(
  userId: string,
  data: {
    name: string;
    type: "CHECKING" | "SAVINGS" | "CASH" | "INVESTMENT";
    openingBalance: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.create({
      data: {
        name: data.name,
        type: data.type,
        openingBalance: data.openingBalance,
        userId
      }
    });

    // Registrar saldo inicial no livro-razão
    if (data.openingBalance > 0) {
      await tx.ledgerEntry.create({
        data: {
          type: "CREDIT",
          amount: data.openingBalance.toFixed(2),
          description: "Saldo inicial da conta",
          userId,
          accountId: account.id
        }
      });
    }

    // Registrar criação no histórico
    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "ACCOUNT",
        entityId: account.id,
        userId,
        details: {
          name: account.name,
          type: account.type,
          openingBalance: account.openingBalance.toFixed(2)
        }
      }
    });

    return account;
  });
}

// Atualizar conta
export async function updateAccount(
  userId: string,
  accountId: string,
  data: {
    name?: string;
    type?: "CHECKING" | "SAVINGS" | "CASH" | "INVESTMENT";
    isActive?: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.findFirst({
      where: {
        id: accountId,
        userId
      }
    });

    if (!account) {
      return null;
    }

    const updatedAccount = await tx.account.update({
      where: {
        id: account.id
      },
      data
    });

    // Registrar atualização no histórico
    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "ACCOUNT",
        entityId: account.id,
        userId,
        details: {
          before: {
            name: account.name,
            type: account.type,
            isActive: account.isActive
          },
          after: {
            name: updatedAccount.name,
            type: updatedAccount.type,
            isActive: updatedAccount.isActive
          }
        }
      }
    });

    return updatedAccount;
  });
}

// Desativar conta
export async function deactivateAccount(
  userId: string,
  accountId: string
) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.findFirst({
      where: {
        id: accountId,
        userId
      }
    });

    if (!account) {
      return false;
    }

    await tx.account.update({
      where: {
        id: account.id
      },
      data: {
        isActive: false
      }
    });

    // Registrar desativação no histórico
    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "ACCOUNT",
        entityId: account.id,
        userId,
        details: {
          action: "DEACTIVATE",
          name: account.name,
          previousStatus: account.isActive,
          newStatus: false
        }
      }
    });

    return true;
  });
}

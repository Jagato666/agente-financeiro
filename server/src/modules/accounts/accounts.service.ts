
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { recalculateGoalProgress } from "../goals/goals.service.js";

export const INVESTMENTS_ACCOUNT_NAME = "Investimentos";

export function isProtectedInvestmentsAccount(account: {
  name: string;
  type: string;
}) {
  return (
    account.type === "INVESTMENT" &&
    account.name.trim().toLowerCase() ===
      INVESTMENTS_ACCOUNT_NAME.toLowerCase()
  );
}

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
      isProtected: isProtectedInvestmentsAccount(accountData),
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

    if (isProtectedInvestmentsAccount(account)) {
      throw new Error(
        "A conta Investimentos é automática e não pode ser alterada ou desativada."
      );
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

    if (isProtectedInvestmentsAccount(account)) {
      throw new Error(
        "A conta Investimentos é automática e não pode ser desativada."
      );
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

// Excluir conta permanentemente (removendo lançamentos e vínculos associados)
export async function deleteAccount(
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

    if (isProtectedInvestmentsAccount(account)) {
      throw new Error(
        "A conta Investimentos é automática e não pode ser excluída."
      );
    }

    const accountTransactions = await tx.transaction.findMany({
      where: {
        accountId: account.id,
        userId
      },
      select: { id: true, goalId: true }
    });
    const txIds = accountTransactions.map((item) => item.id);
    const affectedGoalIds = [
      ...new Set(
        accountTransactions
          .map((item) => item.goalId)
          .filter((id): id is string => Boolean(id))
      )
    ];

    const accountTransfers = await tx.transfer.findMany({
      where: {
        userId,
        OR: [
          { fromAccountId: account.id },
          { toAccountId: account.id }
        ]
      },
      select: { id: true }
    });
    const transferIds = accountTransfers.map((item) => item.id);

    const ledgerScope = [
      { accountId: account.id },
      ...(txIds.length > 0 ? [{ transactionId: { in: txIds } }] : []),
      ...(transferIds.length > 0 ? [{ transferId: { in: transferIds } }] : [])
    ];

    await tx.ledgerEntry.updateMany({
      where: {
        userId,
        reversesEntryId: { not: null },
        OR: ledgerScope
      },
      data: {
        reversesEntryId: null
      }
    });

    await tx.ledgerEntry.deleteMany({
      where: {
        userId,
        OR: ledgerScope
      }
    });

    if (transferIds.length > 0) {
      await tx.transfer.deleteMany({
        where: {
          id: { in: transferIds },
          userId
        }
      });
    }

    if (txIds.length > 0) {
      await tx.transaction.deleteMany({
        where: {
          id: { in: txIds },
          userId
        }
      });
    }

    for (const affectedGoalId of affectedGoalIds) {
      await recalculateGoalProgress(tx, affectedGoalId);
    }

    await tx.recurringExpense.deleteMany({
      where: {
        accountId: account.id,
        userId
      }
    });

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "ACCOUNT",
        entityId: account.id,
        userId,
        details: {
          name: account.name,
          type: account.type
        }
      }
    });

    await tx.account.delete({
      where: {
        id: account.id
      }
    });

    return true;
  });
}

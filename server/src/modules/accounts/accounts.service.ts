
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
  const result = await prisma.account.updateMany({
    where: { id: accountId, userId },
    data
  });

  if (result.count === 0) return null;

  return prisma.account.findFirst({
    where: { id: accountId, userId }
  });
}

// Desativar conta
export async function deactivateAccount(
  userId: string,
  accountId: string
) {
  const result = await prisma.account.updateMany({
    where: { id: accountId, userId },
    data: { isActive: false }
  });

  return result.count > 0;
}

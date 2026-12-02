
import { Prisma } from "@prisma/client";

import { prisma } from "../../config/database.js";

// Criar transferência entre contas
export async function createTransfer(
  userId: string,
  data: {
    amount: number;
    description?: string;
    fromAccountId: string;
    toAccountId: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    // Buscar as duas contas do usuário
    const accounts = await tx.account.findMany({
      where: {
        id: {
          in: [data.fromAccountId, data.toAccountId]
        },
        userId,
        isActive: true
      }
    });

    if (accounts.length !== 2) {
      throw new Error("Uma ou ambas as contas não foram encontradas.");
    }

    const fromAccount = accounts.find(
      (account) => account.id === data.fromAccountId
    );

    const toAccount = accounts.find(
      (account) => account.id === data.toAccountId
    );

    if (!fromAccount || !toAccount) {
      throw new Error("Não foi possível localizar as contas.");
    }

    // Calcular saldo atual da conta de origem
    const entries = await tx.ledgerEntry.findMany({
      where: {
        accountId: fromAccount.id,
        userId
      },
      select: {
        type: true,
        amount: true
      }
    });

    let balance = new Prisma.Decimal(0);

    for (const entry of entries) {
      if (entry.type === "CREDIT") {
        balance = balance.plus(entry.amount);
      }

      if (entry.type === "DEBIT") {
        balance = balance.minus(entry.amount);
      }
    }

    const transferAmount = new Prisma.Decimal(
      data.amount.toFixed(2)
    );

    if (balance.lessThan(transferAmount)) {
      throw new Error("Saldo insuficiente para realizar a transferência.");
    }

    // Registrar a transferência
    const transfer = await tx.transfer.create({
      data: {
        amount: transferAmount,
        description: data.description ?? "Transferência entre contas",
        userId,
        fromAccountId: fromAccount.id,
        toAccountId: toAccount.id
      }
    });

    // Registrar débito na conta de origem
    await tx.ledgerEntry.create({
      data: {
        type: "DEBIT",
        amount: transferAmount,
        description: `Transferência enviada: ${transfer.description}`,
        userId,
        accountId: fromAccount.id,
        transferId: transfer.id
      }
    });

    // Registrar crédito na conta de destino
    await tx.ledgerEntry.create({
      data: {
        type: "CREDIT",
        amount: transferAmount,
        description: `Transferência recebida: ${transfer.description}`,
        userId,
        accountId: toAccount.id,
        transferId: transfer.id
      }
    });

    // Registrar transferência no histórico de auditoria
    await tx.auditLog.create({
      data: {
        action: "TRANSFER",
        entityType: "TRANSFER",
        entityId: transfer.id,
        userId,
        details: {
          amount: transferAmount.toFixed(2),
          description: transfer.description,
          fromAccount: {
            id: fromAccount.id,
            name: fromAccount.name
          },
          toAccount: {
            id: toAccount.id,
            name: toAccount.name
          }
        }
      }
    });

    return transfer;
  });
}

// Listar transferências do usuário
export async function getTransfers(userId: string) {
  return prisma.transfer.findMany({
    where: {
      userId
    },
    include: {
      fromAccount: {
        select: {
          id: true,
          name: true
        }
      },
      toAccount: {
        select: {
          id: true,
          name: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });
}

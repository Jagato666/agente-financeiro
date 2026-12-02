
import { prisma } from "../../config/database.js";

// Listar movimentações do usuário
export async function getTransactions(userId: string) {
  return prisma.transaction.findMany({
    where: { userId },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          type: true
        }
      },
      category: {
        select: {
          id: true,
          name: true,
          color: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });
}

// Criar movimentação
export async function createTransaction(
  userId: string,
  data: {
    description: string;
    amount: number;
    type: "INCOME" | "EXPENSE";
    status: "PENDING" | "PAID";
    accountId: string;
    categoryId?: string | null;
    dueDate?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.findFirst({
      where: {
        id: data.accountId,
        userId,
        isActive: true
      }
    });

    if (!account) {
      throw new Error("Conta não encontrada ou inativa.");
    }

    if (data.categoryId) {
      const category = await tx.category.findFirst({
        where: {
          id: data.categoryId,
          userId,
          type: data.type,
          isActive: true
        }
      });

      if (!category) {
        throw new Error("Categoria inválida.");
      }
    }

    const transaction = await tx.transaction.create({
      data: {
        description: data.description,
        amount: data.amount.toFixed(2),
        type: data.type,
        status: data.status,
        dueDate: data.dueDate,
        paidAt: data.status === "PAID" ? new Date() : null,
        userId,
        accountId: data.accountId,
        categoryId: data.categoryId
      }
    });

    if (data.status === "PAID") {
      await tx.ledgerEntry.create({
        data: {
          type: data.type === "INCOME" ? "CREDIT" : "DEBIT",
          amount: data.amount.toFixed(2),
          description: data.description,
          userId,
          accountId: data.accountId,
          transactionId: transaction.id
        }
      });
    }

    // Registrar criação no histórico
    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "TRANSACTION",
        entityId: transaction.id,
        userId,
        details: {
          description: transaction.description,
          amount: transaction.amount.toString(),
          type: transaction.type,
          status: transaction.status
        }
      }
    });

    return transaction;
  });
}

// Atualizar movimentação
export async function updateTransaction(
  userId: string,
  transactionId: string,
  data: {
    description?: string;
    amount?: number;
    accountId?: string;
    categoryId?: string | null;
    dueDate?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        userId
      },
      include: {
        ledgerEntries: {
          where: {
            reversedBy: null,
            reversesEntryId: null
          }
        }
      }
    });

    if (!existing) {
      return null;
    }

    if (existing.status === "CANCELLED") {
      throw new Error("Não é possível editar uma movimentação cancelada.");
    }

    if (data.accountId) {
      const account = await tx.account.findFirst({
        where: {
          id: data.accountId,
          userId,
          isActive: true
        }
      });

      if (!account) {
        throw new Error("Conta não encontrada ou inativa.");
      }
    }

    if (data.categoryId) {
      const category = await tx.category.findFirst({
        where: {
          id: data.categoryId,
          userId,
          type: existing.type,
          isActive: true
        }
      });

      if (!category) {
        throw new Error("Categoria inválida.");
      }
    }

    // Estornar lançamentos originais ainda ativos
    for (const entry of existing.ledgerEntries) {
      await tx.ledgerEntry.create({
        data: {
          type: entry.type === "CREDIT" ? "DEBIT" : "CREDIT",
          amount: entry.amount,
          description: `Estorno: ${entry.description}`,
          userId,
          accountId: entry.accountId,
          transactionId: existing.id,
          reversesEntryId: entry.id
        }
      });
    }

    const updated = await tx.transaction.update({
      where: {
        id: existing.id
      },
      data: {
        ...(data.description !== undefined && {
          description: data.description
        }),
        ...(data.amount !== undefined && {
          amount: data.amount.toFixed(2)
        }),
        ...(data.accountId !== undefined && {
          accountId: data.accountId
        }),
        ...(data.categoryId !== undefined && {
          categoryId: data.categoryId
        }),
        ...(data.dueDate !== undefined && {
          dueDate: data.dueDate
        })
      }
    });

    if (existing.status === "PAID") {
      await tx.ledgerEntry.create({
        data: {
          type: existing.type === "INCOME" ? "CREDIT" : "DEBIT",
          amount: (data.amount ?? Number(existing.amount)).toFixed(2),
          description: data.description ?? existing.description,
          userId,
          accountId: data.accountId ?? existing.accountId,
          transactionId: existing.id
        }
      });
    }

    // Registrar edição no histórico
    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "TRANSACTION",
        entityId: updated.id,
        userId,
        details: {
          before: {
            description: existing.description,
            amount: existing.amount.toString(),
            accountId: existing.accountId,
            categoryId: existing.categoryId,
            dueDate: existing.dueDate?.toISOString() ?? null
          },
          after: {
            description: updated.description,
            amount: updated.amount.toString(),
            accountId: updated.accountId,
            categoryId: updated.categoryId,
            dueDate: updated.dueDate?.toISOString() ?? null
          }
        }
      }
    });

    return updated;
  });
}

// Marcar movimentação como paga
export async function payTransaction(
  userId: string,
  transactionId: string
) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        userId
      }
    });

    if (!transaction) {
      throw new Error("Movimentação não encontrada.");
    }

    if (transaction.status === "PAID") {
      throw new Error("Esta movimentação já está paga.");
    }

    if (transaction.status === "CANCELLED") {
      throw new Error("Não é possível pagar uma movimentação cancelada.");
    }

    const account = await tx.account.findFirst({
      where: {
        id: transaction.accountId,
        userId,
        isActive: true
      }
    });

    if (!account) {
      throw new Error("Conta não encontrada ou inativa.");
    }

    await tx.ledgerEntry.create({
      data: {
        type: transaction.type === "INCOME" ? "CREDIT" : "DEBIT",
        amount: transaction.amount,
        description: transaction.description,
        userId,
        accountId: transaction.accountId,
        transactionId: transaction.id
      }
    });

    const updated = await tx.transaction.update({
      where: {
        id: transaction.id
      },
      data: {
        status: "PAID",
        paidAt: new Date()
      }
    });

    // Registrar pagamento no histórico
    await tx.auditLog.create({
      data: {
        action: "PAY",
        entityType: "TRANSACTION",
        entityId: transaction.id,
        userId,
        details: {
          description: transaction.description,
          amount: transaction.amount.toString(),
          type: transaction.type,
          accountId: transaction.accountId
        }
      }
    });

    return updated;
  });
}

// Cancelar movimentação
export async function cancelTransaction(
  userId: string,
  transactionId: string
) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        userId
      },
      include: {
        ledgerEntries: {
          where: {
            reversedBy: null,
            reversesEntryId: null
          }
        }
      }
    });

    if (!transaction) {
      throw new Error("Movimentação não encontrada.");
    }

    if (transaction.status === "CANCELLED") {
      throw new Error("Esta movimentação já está cancelada.");
    }

    // Estornar os lançamentos ativos, caso já tenha sido paga
    for (const entry of transaction.ledgerEntries) {
      await tx.ledgerEntry.create({
        data: {
          type: entry.type === "CREDIT" ? "DEBIT" : "CREDIT",
          amount: entry.amount,
          description: `Estorno de cancelamento: ${entry.description}`,
          userId,
          accountId: entry.accountId,
          transactionId: transaction.id,
          reversesEntryId: entry.id
        }
      });
    }

    // Preservar o registro e alterar apenas o status
    const updated = await tx.transaction.update({
      where: {
        id: transaction.id
      },
      data: {
        status: "CANCELLED"
      }
    });

    // Registrar cancelamento no histórico
    await tx.auditLog.create({
      data: {
        action: "CANCEL",
        entityType: "TRANSACTION",
        entityId: transaction.id,
        userId,
        details: {
          description: transaction.description,
          amount: transaction.amount.toString(),
          previousStatus: transaction.status
        }
      }
    });

    return updated;
  });
}


import { prisma } from "../../config/database.js";
import { syncRecurringExpenses } from "../recurring/recurring.service.js";

// Listar movimentações do usuário
export async function getTransactions(userId: string) {
  await syncRecurringExpenses(userId);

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
    paidAt?: Date | null;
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
          type: data.type
        }
      });

      if (!category) {
        throw new Error("Categoria inválida.");
      }
    }

    const effectivePaidAt =
      data.status === "PAID" ? data.paidAt ?? new Date() : null;

    const transaction = await tx.transaction.create({
      data: {
        description: data.description,
        amount: data.amount.toFixed(2),
        type: data.type,
        status: data.status,
        dueDate: data.dueDate,
        paidAt: effectivePaidAt,
        userId,
        accountId: data.accountId,
        categoryId: data.categoryId
      }
    });

    if (data.status === "PAID" && effectivePaidAt) {
      await tx.ledgerEntry.create({
        data: {
          type: data.type === "INCOME" ? "CREDIT" : "DEBIT",
          amount: data.amount.toFixed(2),
          description: data.description,
          occurredAt: effectivePaidAt,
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
    type?: "INCOME" | "EXPENSE";
    status?: "PENDING" | "PAID";
    accountId?: string;
    categoryId?: string | null;
    dueDate?: Date | null;
    paidAt?: Date | null;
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

    const nextType = data.type ?? existing.type;
    const nextStatus = data.status ?? existing.status;
    const nextCategoryId =
      data.categoryId !== undefined ? data.categoryId : existing.categoryId;

    if (nextCategoryId) {
      const category = await tx.category.findFirst({
        where: {
          id: nextCategoryId,
          userId,
          type: nextType
        }
      });

      if (!category) {
        throw new Error("Categoria inválida para o tipo selecionado.");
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

    const nextPaidAt =
      nextStatus === "PAID"
        ? data.paidAt !== undefined
          ? data.paidAt ?? new Date()
          : existing.paidAt ?? new Date()
        : null;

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
        ...(data.type !== undefined && {
          type: data.type
        }),
        ...(data.status !== undefined && {
          status: data.status
        }),
        paidAt: nextPaidAt,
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

    if (nextStatus === "PAID" && nextPaidAt) {
      await tx.ledgerEntry.create({
        data: {
          type: nextType === "INCOME" ? "CREDIT" : "DEBIT",
          amount: (data.amount ?? Number(existing.amount)).toFixed(2),
          description: data.description ?? existing.description,
          occurredAt: nextPaidAt,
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
            type: existing.type,
            status: existing.status,
            accountId: existing.accountId,
            categoryId: existing.categoryId,
            dueDate: existing.dueDate?.toISOString() ?? null
          },
          after: {
            description: updated.description,
            amount: updated.amount.toString(),
            type: updated.type,
            status: updated.status,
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
  transactionId: string,
  paidAt?: Date | null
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

    const effectivePaidAt = paidAt ?? new Date();

    await tx.ledgerEntry.create({
      data: {
        type: transaction.type === "INCOME" ? "CREDIT" : "DEBIT",
        amount: transaction.amount,
        description: transaction.description,
        occurredAt: effectivePaidAt,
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
        paidAt: effectivePaidAt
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

// Excluir movimentação permanentemente
export async function deleteTransaction(
  userId: string,
  transactionId: string
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        userId
      }
    });

    if (!existing) {
      return false;
    }

    // Remover vínculo de estorno entre lançamentos antes de apagá-los
    await tx.ledgerEntry.updateMany({
      where: {
        transactionId: existing.id,
        reversesEntryId: {
          not: null
        }
      },
      data: {
        reversesEntryId: null
      }
    });

    await tx.ledgerEntry.deleteMany({
      where: {
        transactionId: existing.id
      }
    });

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "TRANSACTION",
        entityId: existing.id,
        userId,
        details: {
          description: existing.description,
          amount: existing.amount.toString(),
          type: existing.type,
          status: existing.status
        }
      }
    });

    await tx.transaction.delete({
      where: {
        id: existing.id
      }
    });

    return true;
  });
}

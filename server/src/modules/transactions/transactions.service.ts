
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../../config/database.js";
import { syncRecurringExpenses } from "../recurring/recurring.service.js";
import { recalculateGoalProgress } from "../goals/goals.service.js";
import { isProtectedInvestmentsAccount } from "../accounts/accounts.service.js";

const RECEIPTS_DIR = path.resolve(process.cwd(), "uploads", "receipts");
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf"
};

function removeReceiptFileSafe(receiptPath: string | null | undefined) {
  if (!receiptPath) return;
  const fullPath = path.join(RECEIPTS_DIR, path.basename(receiptPath));
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignora erro de remoção física se o arquivo já não existir
    }
  }
}

// Listar movimentações do usuário (com busca e filtros opcionais)
export async function getTransactions(
  userId: string,
  filters?: {
    search?: string;
    type?: "INCOME" | "EXPENSE";
    status?: "PENDING" | "PAID" | "CANCELLED";
    categoryId?: string;
    startDate?: string;
    endDate?: string;
  }
) {
  await syncRecurringExpenses(userId);

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      ...(filters?.search
        ? {
            description: {
              contains: filters.search,
              mode: "insensitive"
            }
          }
        : {}),
      ...(filters?.type ? { type: filters.type } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.categoryId === "NONE"
        ? { categoryId: null }
        : filters?.categoryId
          ? { categoryId: filters.categoryId }
          : {})
    },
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
      },
      goal: {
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

  const mappedTransactions = transactions.map((tx) => ({
    ...tx,
    account: {
      ...tx.account,
      isProtected: isProtectedInvestmentsAccount(tx.account)
    }
  }));

  if (!filters?.startDate && !filters?.endDate) {
    return mappedTransactions;
  }

  return mappedTransactions.filter((tx) => {
    const referenceDate = tx.paidAt ?? tx.dueDate ?? tx.createdAt;
    const dateKey = referenceDate.toISOString().slice(0, 10);

    if (filters.startDate && dateKey < filters.startDate) {
      return false;
    }

    if (filters.endDate && dateKey > filters.endDate) {
      return false;
    }

    return true;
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

    if (isProtectedInvestmentsAccount(account)) {
      throw new Error(
        "A conta Investimentos é gerenciada automaticamente pela aba Investimentos."
      );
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
        account: {
          select: {
            name: true,
            type: true
          }
        },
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

    if (isProtectedInvestmentsAccount(existing.account)) {
      throw new Error(
        "Movimentações da conta Investimentos só podem ser alteradas pela aba Investimentos."
      );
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

      if (isProtectedInvestmentsAccount(account)) {
        throw new Error(
          "A conta Investimentos é gerenciada automaticamente pela aba Investimentos."
        );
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

    if (existing.goalId) {
      await recalculateGoalProgress(tx, existing.goalId);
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

    if (isProtectedInvestmentsAccount(account)) {
      throw new Error(
        "A conta Investimentos é gerenciada automaticamente pela aba Investimentos."
      );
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

    if (transaction.goalId) {
      await recalculateGoalProgress(tx, transaction.goalId);
    }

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

    if (transaction.goalId) {
      await recalculateGoalProgress(tx, transaction.goalId);
    }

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
      },
      include: {
        account: {
          select: {
            name: true,
            type: true
          }
        }
      }
    });

    if (!existing) {
      return false;
    }

    if (isProtectedInvestmentsAccount(existing.account)) {
      throw new Error(
        "Movimentações da conta Investimentos só podem ser excluídas pela aba Investimentos."
      );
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

    if (existing.goalId) {
      await recalculateGoalProgress(tx, existing.goalId);
    }

    removeReceiptFileSafe(existing.receiptPath);

    return true;
  });
}

// Anexar ou substituir comprovante de uma movimentação
export async function attachTransactionReceipt(
  userId: string,
  transactionId: string,
  data: {
    fileName: string;
    mimeType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
    dataBase64: string;
  }
) {
  const existing = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      userId
    }
  });

  if (!existing) {
    return null;
  }

  const rawBase64 = data.dataBase64.includes(",")
    ? data.dataBase64.slice(data.dataBase64.indexOf(",") + 1)
    : data.dataBase64;

  const buffer = Buffer.from(rawBase64, "base64");

  if (buffer.length === 0) {
    throw new Error("Arquivo de comprovante inválido ou vazio.");
  }

  if (buffer.length > MAX_RECEIPT_BYTES) {
    throw new Error("O comprovante deve ter no máximo 5 MB.");
  }

  fs.mkdirSync(RECEIPTS_DIR, { recursive: true });

  const ext = MIME_TO_EXT[data.mimeType] ?? ".bin";
  const storedFileName = `${existing.id}-${Date.now()}${ext}`;
  const destinationPath = path.join(RECEIPTS_DIR, storedFileName);

  fs.writeFileSync(destinationPath, buffer);

  const previousReceiptPath = existing.receiptPath;

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.transaction.update({
      where: { id: existing.id },
      data: {
        receiptName: data.fileName,
        receiptMime: data.mimeType,
        receiptPath: storedFileName
      }
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "TRANSACTION",
        entityId: existing.id,
        userId,
        details: {
          action: "ATTACH_RECEIPT",
          receiptName: data.fileName,
          receiptMime: data.mimeType
        }
      }
    });

    return saved;
  });

  if (previousReceiptPath && previousReceiptPath !== storedFileName) {
    removeReceiptFileSafe(previousReceiptPath);
  }

  return updated;
}

// Obter comprovante de uma movimentação do usuário
export async function getTransactionReceipt(
  userId: string,
  transactionId: string
) {
  const existing = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      userId
    },
    select: {
      receiptName: true,
      receiptMime: true,
      receiptPath: true
    }
  });

  if (!existing || !existing.receiptPath || !existing.receiptMime) {
    return null;
  }

  const fullPath = path.join(RECEIPTS_DIR, path.basename(existing.receiptPath));
  if (!fs.existsSync(fullPath)) {
    return null;
  }

  return {
    fullPath,
    fileName: existing.receiptName ?? path.basename(existing.receiptPath),
    mimeType: existing.receiptMime
  };
}

// Remover comprovante de uma movimentação
export async function removeTransactionReceipt(
  userId: string,
  transactionId: string
) {
  const existing = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      userId
    }
  });

  if (!existing) {
    return false;
  }

  await prisma.$transaction(async (tx) => {
    await tx.transaction.update({
      where: { id: existing.id },
      data: {
        receiptName: null,
        receiptMime: null,
        receiptPath: null
      }
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "TRANSACTION",
        entityId: existing.id,
        userId,
        details: {
          action: "REMOVE_RECEIPT",
          previousReceiptName: existing.receiptName
        }
      }
    });
  });

  removeReceiptFileSafe(existing.receiptPath);

  return true;
}

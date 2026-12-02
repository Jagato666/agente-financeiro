
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

// Listar orçamentos e calcular gastos realizados
export async function getBudgets(userId: string) {
  const budgets = await prisma.budget.findMany({
    where: { userId },
    include: {
      category: {
        select: {
          id: true,
          name: true,
          color: true,
          type: true
        }
      }
    },
    orderBy: [
      { referenceYear: "desc" },
      { referenceMonth: "desc" }
    ]
  });

  if (budgets.length === 0) {
    return [];
  }

  // Encontrar o primeiro e o último mês dos orçamentos
  const periods = budgets.map((budget) => ({
    start: new Date(Date.UTC(
      budget.referenceYear,
      budget.referenceMonth - 1,
      1
    )),
    end: new Date(Date.UTC(
      budget.referenceYear,
      budget.referenceMonth,
      1
    ))
  }));

  const earliestDate = new Date(
    Math.min(...periods.map((period) => period.start.getTime()))
  );

  const latestDate = new Date(
    Math.max(...periods.map((period) => period.end.getTime()))
  );

  const categoryIds = [
    ...new Set(budgets.map((budget) => budget.categoryId))
  ];

  // Buscar despesas efetivamente pagas
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      type: "EXPENSE",
      status: "PAID",
      paidAt: {
        gte: earliestDate,
        lt: latestDate
      },
      categoryId: {
        in: categoryIds
      }
    },
    select: {
      amount: true,
      categoryId: true,
      paidAt: true
    }
  });

  // Somar gastos por categoria e mês
  const expenses = new Map<string, Prisma.Decimal>();

  for (const transaction of transactions) {
    if (!transaction.categoryId || !transaction.paidAt) {
      continue;
    }

    const month = transaction.paidAt.getUTCMonth() + 1;
    const year = transaction.paidAt.getUTCFullYear();

    const key = `${transaction.categoryId}-${month}-${year}`;

    const current = expenses.get(key) ?? new Prisma.Decimal(0);

    expenses.set(
      key,
      current.plus(transaction.amount)
    );
  }

  // Calcular utilização de cada orçamento
  return budgets.map((budget) => {
    const key = `${budget.categoryId}-${budget.referenceMonth}-${budget.referenceYear}`;

    const spent = expenses.get(key) ?? new Prisma.Decimal(0);
    const amount = new Prisma.Decimal(budget.amount);
    const remaining = amount.minus(spent);

    const percentage = amount.isZero()
      ? new Prisma.Decimal(0)
      : spent.dividedBy(amount).times(100);

    const percentageNumber = percentage.toNumber();

    let alert: "NORMAL" | "WARNING" | "EXCEEDED" = "NORMAL";

    if (percentageNumber >= 100) {
      alert = "EXCEEDED";
    } else if (percentageNumber >= 80) {
      alert = "WARNING";
    }

    return {
      ...budget,
      amount: amount.toFixed(2),
      spent: spent.toFixed(2),
      remaining: remaining.toFixed(2),
      percentage: Number(percentageNumber.toFixed(2)),
      alert
    };
  });
}

// Criar orçamento
export async function createBudget(
  userId: string,
  data: {
    name?: string | null;
    amount: number;
    referenceMonth: number;
    referenceYear: number;
    categoryId: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const category = await tx.category.findFirst({
      where: {
        id: data.categoryId,
        userId,
        type: "EXPENSE",
        isActive: true
      }
    });

    if (!category) {
      throw new Error("Categoria de despesa não encontrada ou inativa.");
    }

    const budget = await tx.budget.create({
      data: {
        name: data.name,
        amount: data.amount.toFixed(2),
        referenceMonth: data.referenceMonth,
        referenceYear: data.referenceYear,
        userId,
        categoryId: category.id
      },
      include: {
        category: true
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "BUDGET",
        entityId: budget.id,
        userId,
        details: {
          name: budget.name,
          amount: budget.amount.toFixed(2),
          referenceMonth: budget.referenceMonth,
          referenceYear: budget.referenceYear,
          categoryId: budget.categoryId,
          categoryName: category.name
        }
      }
    });

    return budget;
  });
}

// Atualizar orçamento
export async function updateBudget(
  userId: string,
  budgetId: string,
  data: {
    name?: string | null;
    amount?: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    const budget = await tx.budget.findFirst({
      where: {
        id: budgetId,
        userId
      },
      include: {
        category: true
      }
    });

    if (!budget) {
      return null;
    }

    const updatedBudget = await tx.budget.update({
      where: {
        id: budget.id
      },
      data: {
        ...(data.name !== undefined && {
          name: data.name
        }),
        ...(data.amount !== undefined && {
          amount: data.amount.toFixed(2)
        })
      },
      include: {
        category: true
      }
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "BUDGET",
        entityId: budget.id,
        userId,
        details: {
          before: {
            name: budget.name,
            amount: budget.amount.toFixed(2)
          },
          after: {
            name: updatedBudget.name,
            amount: updatedBudget.amount.toFixed(2)
          }
        }
      }
    });

    return updatedBudget;
  });
}

// Excluir orçamento
export async function deleteBudget(
  userId: string,
  budgetId: string
) {
  return prisma.$transaction(async (tx) => {
    const budget = await tx.budget.findFirst({
      where: {
        id: budgetId,
        userId
      }
    });

    if (!budget) {
      return false;
    }

    // Registrar no histórico antes de excluir
    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "BUDGET",
        entityId: budget.id,
        userId,
        details: {
          name: budget.name,
          amount: budget.amount.toFixed(2),
          referenceMonth: budget.referenceMonth,
          referenceYear: budget.referenceYear,
          categoryId: budget.categoryId
        }
      }
    });

    await tx.budget.delete({
      where: {
        id: budget.id
      }
    });

    return true;
  });
}

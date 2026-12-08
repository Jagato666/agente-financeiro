import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

const goalTransactionsInclude = {
  transactions: {
    orderBy: [
      { paidAt: "desc" as const },
      { createdAt: "desc" as const }
    ],
    include: {
      account: {
        select: {
          id: true,
          name: true
        }
      }
    }
  }
};

// Garantir que exista a categoria "Metas" para o usuário no tipo informado
async function ensureGoalCategory(
  tx: Prisma.TransactionClient,
  userId: string,
  type: "INCOME" | "EXPENSE"
) {
  return tx.category.upsert({
    where: {
      userId_name_type: {
        userId,
        name: "Metas",
        type
      }
    },
    update: {},
    create: {
      userId,
      name: "Metas",
      type,
      color: type === "EXPENSE" ? "#a69cff" : "#14b8a6"
    }
  });
}

// Recalcular o saldo acumulado de uma meta a partir das movimentações pagas vinculadas
export async function recalculateGoalProgress(
  tx: Prisma.TransactionClient,
  goalId: string
) {
  const goal = await tx.financialGoal.findUnique({
    where: { id: goalId },
    include: {
      transactions: {
        where: { status: "PAID" },
        select: {
          type: true,
          amount: true
        }
      }
    }
  });

  if (!goal) {
    return null;
  }

  let accumulated = new Prisma.Decimal(0);

  for (const item of goal.transactions) {
    // EXPENSE na conta = aporte entrando na meta (+)
    // INCOME na conta = resgate retornando da meta para a conta (-)
    if (item.type === "EXPENSE") {
      accumulated = accumulated.plus(item.amount);
    } else if (item.type === "INCOME") {
      accumulated = accumulated.minus(item.amount);
    }
  }

  if (accumulated.lessThan(0)) {
    accumulated = new Prisma.Decimal(0);
  }

  const target = new Prisma.Decimal(goal.targetAmount);

  return tx.financialGoal.update({
    where: { id: goal.id },
    data: {
      currentAmount: accumulated.toFixed(2),
      isCompleted: accumulated.greaterThanOrEqualTo(target)
    }
  });
}

// Calcular informações adicionais da meta
function calculateGoalProgress(goal: {
  targetAmount: Prisma.Decimal;
  currentAmount: Prisma.Decimal;
  deadline: Date | null;
}) {
  const target = new Prisma.Decimal(goal.targetAmount);
  const current = new Prisma.Decimal(goal.currentAmount);

  const remaining = Prisma.Decimal.max(
    target.minus(current),
    new Prisma.Decimal(0)
  );

  const rawPercentage = target.isZero()
    ? new Prisma.Decimal(0)
    : current.dividedBy(target).times(100);

  const percentage = Math.min(
    100,
    Number(rawPercentage.toFixed(2))
  );

  let monthlyContribution = new Prisma.Decimal(0);
  let isOverdue = false;

  if (goal.deadline && remaining.greaterThan(0)) {
    const now = new Date();

    const currentMonth =
      now.getFullYear() * 12 + now.getMonth();

    const deadlineMonth =
      goal.deadline.getUTCFullYear() * 12 +
      goal.deadline.getUTCMonth();

    const monthsRemaining = deadlineMonth - currentMonth + 1;

    if (goal.deadline.getTime() < now.getTime()) {
      isOverdue = true;
    } else {
      monthlyContribution = remaining.dividedBy(
        Math.max(1, monthsRemaining)
      );
    }
  }

  return {
    targetAmount: target.toFixed(2),
    currentAmount: current.toFixed(2),
    remainingAmount: remaining.toFixed(2),
    percentage,
    monthlyContribution: monthlyContribution.toFixed(2),
    isOverdue,
    isCompleted: remaining.equals(0)
  };
}

function formatGoalWithStatement<
  T extends {
    targetAmount: Prisma.Decimal;
    currentAmount: Prisma.Decimal;
    deadline: Date | null;
    transactions: Array<{
      id: string;
      description: string;
      amount: Prisma.Decimal;
      type: "INCOME" | "EXPENSE";
      status: "PENDING" | "PAID" | "CANCELLED";
      paidAt: Date | null;
      dueDate: Date | null;
      createdAt: Date;
      account: { id: string; name: string };
    }>;
  }
>(goal: T) {
  const { transactions, ...goalBase } = goal;

  const statement = transactions.map((item) => ({
    id: item.id,
    description: item.description,
    amount: new Prisma.Decimal(item.amount).toFixed(2),
    type: item.type,
    direction: item.type === "EXPENSE" ? ("DEPOSIT" as const) : ("WITHDRAWAL" as const),
    status: item.status,
    paidAt: item.paidAt ? item.paidAt.toISOString() : null,
    dueDate: item.dueDate ? item.dueDate.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    account: item.account
  }));

  return {
    ...goalBase,
    ...calculateGoalProgress(goal),
    statement
  };
}

// Listar metas do usuário com extrato
export async function getGoals(userId: string) {
  const goals = await prisma.financialGoal.findMany({
    where: { userId },
    include: goalTransactionsInclude,
    orderBy: [
      { isCompleted: "asc" },
      { deadline: "asc" },
      { createdAt: "desc" }
    ]
  });

  return goals.map(formatGoalWithStatement);
}

// Buscar uma meta específica com extrato
export async function getGoal(
  userId: string,
  goalId: string
) {
  const goal = await prisma.financialGoal.findFirst({
    where: {
      id: goalId,
      userId
    },
    include: goalTransactionsInclude
  });

  if (!goal) {
    return null;
  }

  return formatGoalWithStatement(goal);
}

// Criar meta
export async function createGoal(
  userId: string,
  data: {
    name: string;
    description?: string | null;
    targetAmount: number;
    currentAmount: number;
    deadline?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.financialGoal.create({
      data: {
        name: data.name,
        description: data.description,
        targetAmount: data.targetAmount.toFixed(2),
        currentAmount: data.currentAmount.toFixed(2),
        deadline: data.deadline,
        isCompleted: data.currentAmount >= data.targetAmount,
        userId
      },
      include: goalTransactionsInclude
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "FINANCIAL_GOAL",
        entityId: goal.id,
        userId,
        details: {
          name: goal.name,
          description: goal.description,
          targetAmount: goal.targetAmount.toFixed(2),
          currentAmount: goal.currentAmount.toFixed(2),
          deadline: goal.deadline?.toISOString() ?? null,
          isCompleted: goal.isCompleted
        }
      }
    });

    return formatGoalWithStatement(goal);
  });
}

// Atualizar meta
export async function updateGoal(
  userId: string,
  goalId: string,
  data: {
    name?: string;
    description?: string | null;
    targetAmount?: number;
    currentAmount?: number;
    deadline?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const existingGoal = await tx.financialGoal.findFirst({
      where: {
        id: goalId,
        userId
      }
    });

    if (!existingGoal) {
      return null;
    }

    const targetAmount =
      data.targetAmount ?? Number(existingGoal.targetAmount);

    const currentAmount =
      data.currentAmount ?? Number(existingGoal.currentAmount);

    const updatedGoal = await tx.financialGoal.update({
      where: {
        id: existingGoal.id
      },
      data: {
        ...(data.name !== undefined && {
          name: data.name
        }),
        ...(data.description !== undefined && {
          description: data.description
        }),
        ...(data.targetAmount !== undefined && {
          targetAmount: data.targetAmount.toFixed(2)
        }),
        ...(data.currentAmount !== undefined && {
          currentAmount: data.currentAmount.toFixed(2)
        }),
        ...(data.deadline !== undefined && {
          deadline: data.deadline
        }),
        isCompleted: currentAmount >= targetAmount
      },
      include: goalTransactionsInclude
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "FINANCIAL_GOAL",
        entityId: existingGoal.id,
        userId,
        details: {
          before: {
            name: existingGoal.name,
            description: existingGoal.description,
            targetAmount: existingGoal.targetAmount.toFixed(2),
            currentAmount: existingGoal.currentAmount.toFixed(2),
            deadline: existingGoal.deadline?.toISOString() ?? null,
            isCompleted: existingGoal.isCompleted
          },
          after: {
            name: updatedGoal.name,
            description: updatedGoal.description,
            targetAmount: updatedGoal.targetAmount.toFixed(2),
            currentAmount: updatedGoal.currentAmount.toFixed(2),
            deadline: updatedGoal.deadline?.toISOString() ?? null,
            isCompleted: updatedGoal.isCompleted
          }
        }
      }
    });

    return formatGoalWithStatement(updatedGoal);
  });
}

// Aportar valor de uma conta para a meta (gera movimentação geral vinculada)
export async function contributeToGoal(
  userId: string,
  goalId: string,
  data: {
    accountId: string;
    amount: number;
    description?: string | null;
    date?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.financialGoal.findFirst({
      where: {
        id: goalId,
        userId
      }
    });

    if (!goal) {
      throw new Error("Meta não encontrada.");
    }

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

    const effectiveDate = data.date ?? new Date();
    const txDescription =
      data.description && data.description.trim().length > 0
        ? data.description.trim()
        : `Aporte na meta: ${goal.name}`;

    const goalCategory = await ensureGoalCategory(tx, userId, "EXPENSE");

    const transaction = await tx.transaction.create({
      data: {
        description: txDescription,
        amount: data.amount.toFixed(2),
        type: "EXPENSE",
        status: "PAID",
        paidAt: effectiveDate,
        userId,
        accountId: account.id,
        categoryId: goalCategory.id,
        goalId: goal.id
      }
    });

    await tx.ledgerEntry.create({
      data: {
        type: "DEBIT",
        amount: data.amount.toFixed(2),
        description: txDescription,
        occurredAt: effectiveDate,
        userId,
        accountId: account.id,
        transactionId: transaction.id
      }
    });

    await recalculateGoalProgress(tx, goal.id);

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "TRANSACTION",
        entityId: transaction.id,
        userId,
        details: {
          origin: "GOAL_CONTRIBUTION",
          goalId: goal.id,
          goalName: goal.name,
          accountId: account.id,
          amount: data.amount.toFixed(2),
          description: txDescription
        }
      }
    });

    const refreshed = await tx.financialGoal.findUniqueOrThrow({
      where: { id: goal.id },
      include: goalTransactionsInclude
    });

    return {
      goal: formatGoalWithStatement(refreshed),
      transaction
    };
  });
}

// Resgatar valor da meta de volta para uma conta escolhida (gera movimentação geral vinculada)
export async function withdrawFromGoal(
  userId: string,
  goalId: string,
  data: {
    accountId: string;
    amount: number;
    description?: string | null;
    date?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.financialGoal.findFirst({
      where: {
        id: goalId,
        userId
      }
    });

    if (!goal) {
      throw new Error("Meta não encontrada.");
    }

    const currentSaved = new Prisma.Decimal(goal.currentAmount);
    const requestedWithdraw = new Prisma.Decimal(data.amount);

    if (requestedWithdraw.greaterThan(currentSaved)) {
      throw new Error(
        `O valor de resgate (R$ ${requestedWithdraw.toFixed(2)}) não pode ser maior que o saldo guardado na meta (R$ ${currentSaved.toFixed(2)}).`
      );
    }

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

    const effectiveDate = data.date ?? new Date();
    const txDescription =
      data.description && data.description.trim().length > 0
        ? data.description.trim()
        : `Resgate da meta: ${goal.name}`;

    const goalCategory = await ensureGoalCategory(tx, userId, "INCOME");

    const transaction = await tx.transaction.create({
      data: {
        description: txDescription,
        amount: data.amount.toFixed(2),
        type: "INCOME",
        status: "PAID",
        paidAt: effectiveDate,
        userId,
        accountId: account.id,
        categoryId: goalCategory.id,
        goalId: goal.id
      }
    });

    await tx.ledgerEntry.create({
      data: {
        type: "CREDIT",
        amount: data.amount.toFixed(2),
        description: txDescription,
        occurredAt: effectiveDate,
        userId,
        accountId: account.id,
        transactionId: transaction.id
      }
    });

    await recalculateGoalProgress(tx, goal.id);

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "TRANSACTION",
        entityId: transaction.id,
        userId,
        details: {
          origin: "GOAL_WITHDRAWAL",
          goalId: goal.id,
          goalName: goal.name,
          accountId: account.id,
          amount: data.amount.toFixed(2),
          description: txDescription
        }
      }
    });

    const refreshed = await tx.financialGoal.findUniqueOrThrow({
      where: { id: goal.id },
      include: goalTransactionsInclude
    });

    return {
      goal: formatGoalWithStatement(refreshed),
      transaction
    };
  });
}

// Excluir meta
export async function deleteGoal(
  userId: string,
  goalId: string
) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.financialGoal.findFirst({
      where: {
        id: goalId,
        userId
      }
    });

    if (!goal) {
      return false;
    }

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "FINANCIAL_GOAL",
        entityId: goal.id,
        userId,
        details: {
          name: goal.name,
          description: goal.description,
          targetAmount: goal.targetAmount.toFixed(2),
          currentAmount: goal.currentAmount.toFixed(2),
          deadline: goal.deadline?.toISOString() ?? null,
          isCompleted: goal.isCompleted
        }
      }
    });

    await tx.financialGoal.delete({
      where: {
        id: goal.id
      }
    });

    return true;
  });
}

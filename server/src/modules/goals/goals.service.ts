
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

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
      goal.deadline.getFullYear() * 12 +
      goal.deadline.getMonth();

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

// Listar metas do usuário
export async function getGoals(userId: string) {
  const goals = await prisma.financialGoal.findMany({
    where: { userId },
    orderBy: [
      { isCompleted: "asc" },
      { deadline: "asc" },
      { createdAt: "desc" }
    ]
  });

  return goals.map((goal) => ({
    ...goal,
    ...calculateGoalProgress(goal)
  }));
}

// Buscar uma meta específica
export async function getGoal(
  userId: string,
  goalId: string
) {
  const goal = await prisma.financialGoal.findFirst({
    where: {
      id: goalId,
      userId
    }
  });

  if (!goal) {
    return null;
  }

  return {
    ...goal,
    ...calculateGoalProgress(goal)
  };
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
        isCompleted:
          data.currentAmount >= data.targetAmount,
        userId
      }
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

    return {
      ...goal,
      ...calculateGoalProgress(goal)
    };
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
      }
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

    return {
      ...updatedGoal,
      ...calculateGoalProgress(updatedGoal)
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

    // Registrar no histórico antes de excluir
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

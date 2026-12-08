import { prisma } from "../../config/database.js";

type Frequency = "WEEKLY" | "MONTHLY" | "YEARLY";

function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function advanceDueDate(
  currentDate: Date,
  frequency: Frequency,
  preferredDay: number
): Date {
  const year = currentDate.getUTCFullYear();
  const month = currentDate.getUTCMonth();
  const day = currentDate.getUTCDate();

  if (frequency === "WEEKLY") {
    return new Date(Date.UTC(year, month, day + 7, 12, 0, 0));
  }

  if (frequency === "MONTHLY") {
    const targetDate = new Date(Date.UTC(year, month + 1, 1, 12, 0, 0));
    const maxDay = daysInUtcMonth(
      targetDate.getUTCFullYear(),
      targetDate.getUTCMonth()
    );
    const clampedDay = Math.min(preferredDay, maxDay);
    return new Date(
      Date.UTC(
        targetDate.getUTCFullYear(),
        targetDate.getUTCMonth(),
        clampedDay,
        12,
        0,
        0
      )
    );
  }

  // YEARLY
  const nextYear = year + 1;
  const maxDay = daysInUtcMonth(nextYear, month);
  const clampedDay = Math.min(preferredDay, maxDay);
  return new Date(Date.UTC(nextYear, month, clampedDay, 12, 0, 0));
}

// Gerar lançamentos pendentes cujo próximo ciclo já chegou
export async function syncRecurringExpenses(
  userId: string,
  referenceDate: Date = new Date()
) {
  const dueRecurrences = await prisma.recurringExpense.findMany({
    where: {
      userId,
      nextDueDate: {
        lte: referenceDate
      }
    }
  });

  for (const rec of dueRecurrences) {
    await prisma.$transaction(async (tx) => {
      const account = await tx.account.findFirst({
        where: {
          id: rec.accountId,
          userId,
          isActive: true
        }
      });

      if (!account) {
        return;
      }

      let cursor = new Date(rec.nextDueDate);
      let safetyCounter = 0;

      while (cursor <= referenceDate && safetyCounter < 12) {
        await tx.transaction.create({
          data: {
            description: rec.description,
            amount: rec.amount,
            type: "EXPENSE",
            status: "PENDING",
            dueDate: cursor,
            userId,
            accountId: rec.accountId,
            categoryId: rec.categoryId,
            recurringExpenseId: rec.id
          }
        });

        cursor = advanceDueDate(cursor, rec.frequency, rec.dayOfMonth);
        safetyCounter += 1;
      }

      await tx.recurringExpense.update({
        where: { id: rec.id },
        data: { nextDueDate: cursor }
      });
    });
  }
}

export async function getRecurringExpenses(userId: string) {
  await syncRecurringExpenses(userId);

  return prisma.recurringExpense.findMany({
    where: { userId },
    include: {
      account: {
        select: {
          id: true,
          name: true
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
      nextDueDate: "asc"
    }
  });
}

export async function createRecurringExpense(
  userId: string,
  data: {
    description: string;
    amount: number;
    frequency: Frequency;
    nextDueDate: Date;
    accountId: string;
    categoryId?: string | null;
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
          type: "EXPENSE"
        }
      });

      if (!category) {
        throw new Error("Categoria de despesa inválida.");
      }
    }

    const preferredDay = data.nextDueDate.getUTCDate();
    const followingDueDate = advanceDueDate(
      data.nextDueDate,
      data.frequency,
      preferredDay
    );

    const recurring = await tx.recurringExpense.create({
      data: {
        description: data.description,
        amount: data.amount.toFixed(2),
        frequency: data.frequency,
        dayOfMonth: preferredDay,
        nextDueDate: followingDueDate,
        userId,
        accountId: data.accountId,
        categoryId: data.categoryId ?? null
      },
      include: {
        account: {
          select: {
            id: true,
            name: true
          }
        },
        category: {
          select: {
            id: true,
            name: true,
            color: true
          }
        }
      }
    });

    // Gerar o primeiro lançamento pendente já para a data informada
    await tx.transaction.create({
      data: {
        description: data.description,
        amount: data.amount.toFixed(2),
        type: "EXPENSE",
        status: "PENDING",
        dueDate: data.nextDueDate,
        userId,
        accountId: data.accountId,
        categoryId: data.categoryId ?? null,
        recurringExpenseId: recurring.id
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "RECURRING_EXPENSE",
        entityId: recurring.id,
        userId,
        details: {
          description: recurring.description,
          amount: recurring.amount.toString(),
          frequency: recurring.frequency,
          firstDueDate: data.nextDueDate.toISOString(),
          nextDueDate: followingDueDate.toISOString()
        }
      }
    });

    return recurring;
  });
}

export async function deleteRecurringExpense(
  userId: string,
  recurringId: string
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.recurringExpense.findFirst({
      where: {
        id: recurringId,
        userId
      }
    });

    if (!existing) {
      return false;
    }

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "RECURRING_EXPENSE",
        entityId: existing.id,
        userId,
        details: {
          description: existing.description,
          amount: existing.amount.toString(),
          frequency: existing.frequency
        }
      }
    });

    await tx.recurringExpense.delete({
      where: {
        id: existing.id
      }
    });

    return true;
  });
}

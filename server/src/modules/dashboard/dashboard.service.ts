import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

const MONTH_SHORT_NAMES = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez"
];

function formatMonthLabel(date: Date) {
  return `${MONTH_SHORT_NAMES[date.getMonth()]}/${date.getFullYear()}`;
}

function calculatePercentageChange(
  current: Prisma.Decimal,
  previous: Prisma.Decimal
): number | null {
  if (previous.isZero()) {
    return null;
  }

  return Number(
    current
      .minus(previous)
      .dividedBy(previous.abs())
      .times(100)
      .toFixed(1)
  );
}

export async function getDashboardSummary(
  userId: string,
  referenceDate: Date = new Date()
) {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const startOfPreviousMonth = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
  const startOfCurrentMonth = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0);
  const startOfNextMonth = new Date(currentYear, currentMonth + 1, 1, 0, 0, 0, 0);

  const [accounts, transactions] = await Promise.all([
    prisma.account.findMany({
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
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        status: {
          in: ["PAID", "PENDING"]
        }
      },
      select: {
        amount: true,
        type: true,
        status: true,
        paidAt: true,
        dueDate: true,
        createdAt: true
      }
    })
  ]);

  let availableBalance = new Prisma.Decimal(0);

  const mappedAccounts = accounts.map((account) => {
    let balance = new Prisma.Decimal(0);

    for (const entry of account.ledgerEntries) {
      if (entry.type === "CREDIT") {
        balance = balance.plus(entry.amount);
      } else if (entry.type === "DEBIT") {
        balance = balance.minus(entry.amount);
      }
    }

    if (account.isActive) {
      availableBalance = availableBalance.plus(balance);
    }

    return {
      id: account.id,
      name: account.name,
      type: account.type,
      isActive: account.isActive,
      balance: balance.toFixed(2),
      createdAt: account.createdAt
    };
  });

  const activeAccounts = mappedAccounts.filter((account) => account.isActive);

  let monthlyIncome = new Prisma.Decimal(0);
  let monthlyIncomeCount = 0;
  let pendingMonthlyIncome = new Prisma.Decimal(0);

  let monthlyExpense = new Prisma.Decimal(0);
  let monthlyExpenseCount = 0;
  let pendingMonthlyExpense = new Prisma.Decimal(0);

  let previousMonthIncome = new Prisma.Decimal(0);
  let previousMonthExpense = new Prisma.Decimal(0);

  for (const tx of transactions) {
    if (tx.status === "PAID") {
      const effectiveDate = tx.paidAt ?? tx.createdAt;
      if (
        effectiveDate >= startOfCurrentMonth &&
        effectiveDate < startOfNextMonth
      ) {
        if (tx.type === "INCOME") {
          monthlyIncome = monthlyIncome.plus(tx.amount);
          monthlyIncomeCount += 1;
        } else if (tx.type === "EXPENSE") {
          monthlyExpense = monthlyExpense.plus(tx.amount);
          monthlyExpenseCount += 1;
        }
      } else if (
        effectiveDate >= startOfPreviousMonth &&
        effectiveDate < startOfCurrentMonth
      ) {
        if (tx.type === "INCOME") {
          previousMonthIncome = previousMonthIncome.plus(tx.amount);
        } else if (tx.type === "EXPENSE") {
          previousMonthExpense = previousMonthExpense.plus(tx.amount);
        }
      }
    } else if (tx.status === "PENDING") {
      const isCurrentMonthDue = tx.dueDate
        ? tx.dueDate.getUTCFullYear() === currentYear &&
          tx.dueDate.getUTCMonth() === currentMonth
        : tx.createdAt >= startOfCurrentMonth &&
          tx.createdAt < startOfNextMonth;

      if (isCurrentMonthDue) {
        if (tx.type === "INCOME") {
          pendingMonthlyIncome = pendingMonthlyIncome.plus(tx.amount);
        } else if (tx.type === "EXPENSE") {
          pendingMonthlyExpense = pendingMonthlyExpense.plus(tx.amount);
        }
      }
    }
  }

  const monthlyResult = monthlyIncome.minus(monthlyExpense);
  const monthlyResultStatus: "SURPLUS" | "DEFICIT" | "NEUTRAL" =
    monthlyResult.greaterThan(0)
      ? "SURPLUS"
      : monthlyResult.lessThan(0)
        ? "DEFICIT"
        : "NEUTRAL";

  const savingsRate = monthlyIncome.greaterThan(0)
    ? Number(monthlyResult.dividedBy(monthlyIncome).times(100).toFixed(1))
    : null;

  const previousMonthResult = previousMonthIncome.minus(previousMonthExpense);

  const previousMonthComparison = {
    currentMonthLabel: formatMonthLabel(startOfCurrentMonth),
    previousMonthLabel: formatMonthLabel(startOfPreviousMonth),
    previousIncome: previousMonthIncome.toFixed(2),
    previousExpense: previousMonthExpense.toFixed(2),
    previousResult: previousMonthResult.toFixed(2),
    incomeDiff: monthlyIncome.minus(previousMonthIncome).toFixed(2),
    expenseDiff: monthlyExpense.minus(previousMonthExpense).toFixed(2),
    resultDiff: monthlyResult.minus(previousMonthResult).toFixed(2),
    incomeChangePercent: calculatePercentageChange(
      monthlyIncome,
      previousMonthIncome
    ),
    expenseChangePercent: calculatePercentageChange(
      monthlyExpense,
      previousMonthExpense
    ),
    resultChangePercent: calculatePercentageChange(
      monthlyResult,
      previousMonthResult
    )
  };

  return {
    availableBalance: availableBalance.toFixed(2),
    activeAccountsCount: activeAccounts.length,
    monthlyIncome: monthlyIncome.toFixed(2),
    monthlyIncomeCount,
    pendingMonthlyIncome: pendingMonthlyIncome.toFixed(2),
    monthlyExpense: monthlyExpense.toFixed(2),
    monthlyExpenseCount,
    pendingMonthlyExpense: pendingMonthlyExpense.toFixed(2),
    monthlyResult: monthlyResult.toFixed(2),
    monthlyResultStatus,
    savingsRate,
    previousMonthComparison,
    accounts: activeAccounts
  };
}

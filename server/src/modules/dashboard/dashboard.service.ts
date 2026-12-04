import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

export async function getDashboardSummary(
  userId: string,
  referenceDate: Date = new Date()
) {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const startOfCurrentMonth = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0);
  const startOfNextMonth = new Date(currentYear, currentMonth + 1, 1, 0, 0, 0, 0);

  const [accounts, monthlyIncomes] = await Promise.all([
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
        type: "INCOME",
        status: {
          in: ["PAID", "PENDING"]
        }
      },
      select: {
        amount: true,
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

  for (const tx of monthlyIncomes) {
    if (tx.status === "PAID") {
      const effectiveDate = tx.paidAt ?? tx.createdAt;
      if (
        effectiveDate >= startOfCurrentMonth &&
        effectiveDate < startOfNextMonth
      ) {
        monthlyIncome = monthlyIncome.plus(tx.amount);
        monthlyIncomeCount += 1;
      }
    } else if (tx.status === "PENDING") {
      const isCurrentMonthDue = tx.dueDate
        ? tx.dueDate.getUTCFullYear() === currentYear &&
          tx.dueDate.getUTCMonth() === currentMonth
        : tx.createdAt >= startOfCurrentMonth &&
          tx.createdAt < startOfNextMonth;

      if (isCurrentMonthDue) {
        pendingMonthlyIncome = pendingMonthlyIncome.plus(tx.amount);
      }
    }
  }

  return {
    availableBalance: availableBalance.toFixed(2),
    activeAccountsCount: activeAccounts.length,
    monthlyIncome: monthlyIncome.toFixed(2),
    monthlyIncomeCount,
    pendingMonthlyIncome: pendingMonthlyIncome.toFixed(2),
    accounts: activeAccounts
  };
}

import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { isProtectedInvestmentsAccount } from "../accounts/accounts.service.js";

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

function calculateAssetSnapshotUntil(
  operations: Array<{
    type: "BUY" | "SELL" | "DIVIDEND";
    quantity: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    fees: Prisma.Decimal;
    operatedAt: Date;
  }>,
  cutoffExclusive?: Date
) {
  let quantity = new Prisma.Decimal(0);
  let investedAmount = new Prisma.Decimal(0);
  let totalBought = new Prisma.Decimal(0);
  let yieldAmount = new Prisma.Decimal(0);

  for (const op of operations) {
    if (cutoffExclusive && op.operatedAt >= cutoffExclusive) {
      break;
    }

    const amount = new Prisma.Decimal(op.totalAmount);
    const fees = new Prisma.Decimal(op.fees);

    if (op.type === "BUY") {
      const purchaseCost = amount.plus(fees);
      quantity = quantity.plus(op.quantity);
      investedAmount = investedAmount.plus(purchaseCost);
      totalBought = totalBought.plus(purchaseCost);
    } else if (op.type === "SELL") {
      const averageCost = quantity.equals(0)
        ? new Prisma.Decimal(0)
        : investedAmount.dividedBy(quantity);
      const soldQuantity = new Prisma.Decimal(op.quantity);
      const costOfSold = averageCost.times(soldQuantity);
      const saleRevenue = amount.minus(fees);

      quantity = quantity.minus(soldQuantity);
      investedAmount = investedAmount.minus(costOfSold);
      yieldAmount = yieldAmount.plus(saleRevenue.minus(costOfSold));
    } else if (op.type === "DIVIDEND") {
      yieldAmount = yieldAmount.plus(amount.minus(fees));
    }
  }

  if (quantity.lessThanOrEqualTo(0)) {
    investedAmount = new Prisma.Decimal(0);
  }

  const totalValue = investedAmount.plus(yieldAmount);
  const patrimonyValue = Prisma.Decimal.max(totalValue, new Prisma.Decimal(0));

  return {
    investedAmount,
    totalBought,
    yieldAmount,
    totalValue,
    patrimonyValue
  };
}

export async function getDashboardSummary(
  userId: string,
  referenceDate: Date = new Date(),
  periodMonths: 6 | 12 | 36 = 6
) {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const startOfPreviousMonth = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
  const startOfCurrentMonth = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0);
  const startOfNextMonth = new Date(currentYear, currentMonth + 1, 1, 0, 0, 0, 0);

  const [accounts, transactions, investmentAssets] = await Promise.all([
    prisma.account.findMany({
      where: { userId },
      include: {
        ledgerEntries: {
          select: {
            type: true,
            amount: true,
            occurredAt: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    }),
    prisma.transaction.findMany({
      where: {
        userId
      },
      orderBy: {
        createdAt: "desc"
      },
      select: {
        id: true,
        description: true,
        amount: true,
        type: true,
        status: true,
        paidAt: true,
        dueDate: true,
        createdAt: true,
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
    }),
    prisma.investmentAsset.findMany({
      where: {
        userId,
        isActive: true
      },
      include: {
        operations: {
          orderBy: [
            { operatedAt: "asc" },
            { createdAt: "asc" }
          ],
          select: {
            type: true,
            quantity: true,
            totalAmount: true,
            fees: true,
            operatedAt: true
          }
        }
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

    if (account.isActive && !isProtectedInvestmentsAccount(account)) {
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

  // Determinar o último mês a incluir (mês atual ou maior mês com movimentação registrada, limitado a +36 meses)
  const currentMonthIndex = currentYear * 12 + currentMonth;
  const maxAllowedFutureMonthIndex = currentMonthIndex + 36;
  let latestMonthIndex = currentMonthIndex;

  const trackMonthDate = (date: Date | null | undefined) => {
    if (!date) return;
    const idx = date.getFullYear() * 12 + date.getMonth();
    if (idx > latestMonthIndex && idx <= maxAllowedFutureMonthIndex) {
      latestMonthIndex = idx;
    }
  };

  for (const tx of transactions) {
    if (tx.status === "PAID") {
      trackMonthDate(tx.paidAt ?? tx.createdAt);
    }
  }
  for (const account of accounts) {
    if (!account.isActive || isProtectedInvestmentsAccount(account)) continue;
    for (const entry of account.ledgerEntries) {
      trackMonthDate(entry.occurredAt);
    }
  }
  for (const asset of investmentAssets) {
    for (const op of asset.operations) {
      trackMonthDate(op.operatedAt);
    }
  }

  const firstMonthIndex = currentMonthIndex - (periodMonths - 1);
  const totalBucketsCount = latestMonthIndex - firstMonthIndex + 1;
  const previousMonthIndex = currentMonthIndex - 1;
  const spansMultipleYears =
    Math.floor(firstMonthIndex / 12) !== Math.floor(latestMonthIndex / 12);

  const monthlyBuckets = Array.from({ length: totalBucketsCount }, (_, index) => {
    const absMonthIndex = firstMonthIndex + index;
    const bucketYear = Math.floor(absMonthIndex / 12);
    const bucketMonth = ((absMonthIndex % 12) + 12) % 12;
    const start = new Date(bucketYear, bucketMonth, 1, 0, 0, 0, 0);
    const end = new Date(bucketYear, bucketMonth + 1, 1, 0, 0, 0, 0);
    const shortMonth = MONTH_SHORT_NAMES[start.getMonth()];
    const shortYear = String(start.getFullYear()).slice(-2);

    return {
      month: start.getMonth() + 1,
      year: start.getFullYear(),
      label:
        periodMonths > 6 || spansMultipleYears
          ? `${shortMonth}/${shortYear}`
          : shortMonth,
      fullLabel: formatMonthLabel(start),
      start,
      end,
      isPreviousMonth: absMonthIndex === previousMonthIndex,
      hasTransactionActivity: false,
      income: new Prisma.Decimal(0),
      expense: new Prisma.Decimal(0)
    };
  });

  const periodStart = monthlyBuckets[0].start;
  const periodEnd = monthlyBuckets[monthlyBuckets.length - 1].end;
  const categoryExpensesMap = new Map<
    string,
    {
      categoryId: string | null;
      name: string;
      color: string;
      amount: Prisma.Decimal;
    }
  >();

  for (const tx of transactions) {
    if (tx.status === "PAID") {
      const effectiveDate = tx.paidAt ?? tx.createdAt;

      if (effectiveDate >= periodStart && effectiveDate < periodEnd) {
        const bucket = monthlyBuckets.find(
          (item) => effectiveDate >= item.start && effectiveDate < item.end
        );

        if (bucket) {
          bucket.hasTransactionActivity = true;
          if (tx.type === "INCOME") {
            bucket.income = bucket.income.plus(tx.amount);
          } else if (tx.type === "EXPENSE") {
            bucket.expense = bucket.expense.plus(tx.amount);
          }
        }
      }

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

          const categoryKey = tx.category?.id ?? "uncategorized";
          const existingCategory = categoryExpensesMap.get(categoryKey);

          if (existingCategory) {
            existingCategory.amount = existingCategory.amount.plus(tx.amount);
          } else {
            categoryExpensesMap.set(categoryKey, {
              categoryId: tx.category?.id ?? null,
              name: tx.category?.name ?? "Sem categoria",
              color: tx.category?.color ?? "#64748b",
              amount: new Prisma.Decimal(tx.amount)
            });
          }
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

  const incomeVsExpenseChart = monthlyBuckets
    .filter((bucket) => bucket.hasTransactionActivity || bucket.isPreviousMonth)
    .map((bucket) => ({
      month: bucket.month,
      year: bucket.year,
      label: bucket.label,
      fullLabel: bucket.fullLabel,
      income: bucket.income.toFixed(2),
      expense: bucket.expense.toFixed(2),
      result: bucket.income.minus(bucket.expense).toFixed(2)
    }));

  const expensesByCategory = Array.from(categoryExpensesMap.values())
    .sort((a, b) => b.amount.comparedTo(a.amount))
    .map((item) => ({
      categoryId: item.categoryId,
      name: item.name,
      color: item.color,
      amount: item.amount.toFixed(2),
      percentage: monthlyExpense.greaterThan(0)
        ? Number(item.amount.dividedBy(monthlyExpense).times(100).toFixed(1))
        : 0
    }));

  const todayUtcMidnight = Date.UTC(
    currentYear,
    currentMonth,
    referenceDate.getDate()
  );

  const pendingExpenseTransactions = transactions.filter(
    (tx) => tx.status === "PENDING" && tx.type === "EXPENSE"
  );

  let upcomingBillsTotalAmount = new Prisma.Decimal(0);
  for (const bill of pendingExpenseTransactions) {
    upcomingBillsTotalAmount = upcomingBillsTotalAmount.plus(bill.amount);
  }

  const upcomingBills = pendingExpenseTransactions
    .map((tx) => {
      let daysUntilDue: number | null = null;
      let dueStatus:
        | "OVERDUE"
        | "DUE_TODAY"
        | "DUE_SOON"
        | "UPCOMING"
        | "NO_DUE_DATE" = "NO_DUE_DATE";

      if (tx.dueDate) {
        const dueUtcMidnight = Date.UTC(
          tx.dueDate.getUTCFullYear(),
          tx.dueDate.getUTCMonth(),
          tx.dueDate.getUTCDate()
        );
        daysUntilDue = Math.round(
          (dueUtcMidnight - todayUtcMidnight) / 86_400_000
        );

        if (daysUntilDue < 0) {
          dueStatus = "OVERDUE";
        } else if (daysUntilDue === 0) {
          dueStatus = "DUE_TODAY";
        } else if (daysUntilDue <= 7) {
          dueStatus = "DUE_SOON";
        } else {
          dueStatus = "UPCOMING";
        }
      }

      return {
        id: tx.id,
        description: tx.description,
        amount: new Prisma.Decimal(tx.amount).toFixed(2),
        dueDate: tx.dueDate ? tx.dueDate.toISOString() : null,
        createdAt: tx.createdAt.toISOString(),
        daysUntilDue,
        dueStatus,
        account: tx.account,
        category: tx.category
      };
    })
    .sort((a, b) => {
      if (a.daysUntilDue !== null && b.daysUntilDue !== null) {
        return a.daysUntilDue - b.daysUntilDue;
      }
      if (a.daysUntilDue !== null) return -1;
      if (b.daysUntilDue !== null) return 1;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    })
    .slice(0, 6);

  const recentTransactions = transactions.slice(0, 6).map((tx) => ({
    id: tx.id,
    description: tx.description,
    amount: new Prisma.Decimal(tx.amount).toFixed(2),
    type: tx.type,
    status: tx.status,
    dueDate: tx.dueDate ? tx.dueDate.toISOString() : null,
    paidAt: tx.paidAt ? tx.paidAt.toISOString() : null,
    createdAt: tx.createdAt.toISOString(),
    account: tx.account,
    category: tx.category
  }));

  const activeAccountRecords = accounts.filter(
    (account) => account.isActive && !isProtectedInvestmentsAccount(account)
  );

  let currentInvestedBalance = new Prisma.Decimal(0);
  let totalInvestmentsInvested = new Prisma.Decimal(0);
  let totalInvestmentsYield = new Prisma.Decimal(0);
  let totalInvestmentsBought = new Prisma.Decimal(0);

  for (const asset of investmentAssets) {
    const snapshot = calculateAssetSnapshotUntil(asset.operations);
    currentInvestedBalance = currentInvestedBalance.plus(snapshot.patrimonyValue);
    totalInvestmentsInvested = totalInvestmentsInvested.plus(
      snapshot.investedAmount
    );
    totalInvestmentsYield = totalInvestmentsYield.plus(snapshot.yieldAmount);
    totalInvestmentsBought = totalInvestmentsBought.plus(snapshot.totalBought);
  }

  const totalInvestmentsCurrentValue = totalInvestmentsInvested.plus(
    totalInvestmentsYield
  );
  const investmentsBaseForPercent = totalInvestmentsInvested.greaterThan(0)
    ? totalInvestmentsInvested
    : totalInvestmentsBought;
  const investmentsYieldPercentage = investmentsBaseForPercent.greaterThan(0)
    ? Number(
        totalInvestmentsYield
          .dividedBy(investmentsBaseForPercent)
          .times(100)
          .toFixed(2)
      )
    : 0;

  const investmentChartPoints: Array<{
    month: number;
    year: number;
    label: string;
    fullLabel: string;
    invested: string;
    yieldAmount: string;
    totalValue: string;
  }> = [];

  const allPatrimonyPoints = monthlyBuckets.map((bucket) => {
    let bucketAccountsBalance = new Prisma.Decimal(0);
    let hasPatrimonyActivity = bucket.hasTransactionActivity;

    for (const account of activeAccountRecords) {
      for (const entry of account.ledgerEntries) {
        if (entry.occurredAt >= bucket.start && entry.occurredAt < bucket.end) {
          hasPatrimonyActivity = true;
        }
        if (entry.occurredAt < bucket.end) {
          if (entry.type === "CREDIT") {
            bucketAccountsBalance = bucketAccountsBalance.plus(entry.amount);
          } else if (entry.type === "DEBIT") {
            bucketAccountsBalance = bucketAccountsBalance.minus(entry.amount);
          }
        }
      }
    }

    let bucketInvestedBalance = new Prisma.Decimal(0);
    let bucketInvestmentsPrincipal = new Prisma.Decimal(0);
    let bucketInvestmentsYield = new Prisma.Decimal(0);
    let hasInvestmentActivity = false;

    for (const asset of investmentAssets) {
      if (
        asset.operations.some(
          (op) => op.operatedAt >= bucket.start && op.operatedAt < bucket.end
        )
      ) {
        hasPatrimonyActivity = true;
        hasInvestmentActivity = true;
      }
      const snapshot = calculateAssetSnapshotUntil(asset.operations, bucket.end);
      bucketInvestedBalance = bucketInvestedBalance.plus(snapshot.patrimonyValue);
      bucketInvestmentsPrincipal = bucketInvestmentsPrincipal.plus(
        snapshot.investedAmount
      );
      bucketInvestmentsYield = bucketInvestmentsYield.plus(snapshot.yieldAmount);
    }

    if (hasInvestmentActivity || bucket.isPreviousMonth) {
      const bucketInvestmentsTotal = bucketInvestmentsPrincipal.plus(
        bucketInvestmentsYield
      );
      investmentChartPoints.push({
        month: bucket.month,
        year: bucket.year,
        label: bucket.label,
        fullLabel: bucket.fullLabel,
        invested: bucketInvestmentsPrincipal.toFixed(2),
        yieldAmount: bucketInvestmentsYield.toFixed(2),
        totalValue: bucketInvestmentsTotal.toFixed(2)
      });
    }

    const totalPatrimony = bucketAccountsBalance.plus(bucketInvestedBalance);

    return {
      month: bucket.month,
      year: bucket.year,
      label: bucket.label,
      fullLabel: bucket.fullLabel,
      accountsBalance: bucketAccountsBalance.toFixed(2),
      investedBalance: bucketInvestedBalance.toFixed(2),
      totalPatrimony: totalPatrimony.toFixed(2),
      totalDecimal: totalPatrimony,
      includeInSeries: hasPatrimonyActivity || bucket.isPreviousMonth
    };
  });

  const investmentsOverview = {
    totalInvested: totalInvestmentsInvested.toFixed(2),
    totalYield: totalInvestmentsYield.toFixed(2),
    totalCurrentValue: totalInvestmentsCurrentValue.toFixed(2),
    yieldPercentage: investmentsYieldPercentage,
    assetsCount: investmentAssets.length,
    chartSeries: investmentChartPoints
  };

  const patrimonyPoints = allPatrimonyPoints.filter(
    (point) => point.includeInSeries
  );

  const currentTotalPatrimony = availableBalance.plus(currentInvestedBalance);
  const firstBucketPatrimony =
    patrimonyPoints[0]?.totalDecimal ?? new Prisma.Decimal(0);
  const patrimonyPeriodDiff = currentTotalPatrimony.minus(firstBucketPatrimony);

  const patrimonyEvolution = {
    currentPatrimony: currentTotalPatrimony.toFixed(2),
    accountsBalance: availableBalance.toFixed(2),
    investedBalance: currentInvestedBalance.toFixed(2),
    periodChangeAmount: patrimonyPeriodDiff.toFixed(2),
    periodChangePercent: calculatePercentageChange(
      currentTotalPatrimony,
      firstBucketPatrimony
    ),
    series: patrimonyPoints.map(
      ({ totalDecimal: _ignored, includeInSeries: _inc, ...point }) => point
    )
  };

  return {
    periodMonths,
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
    incomeVsExpenseChart,
    expensesByCategory,
    upcomingBills,
    upcomingBillsCount: pendingExpenseTransactions.length,
    upcomingBillsTotalAmount: upcomingBillsTotalAmount.toFixed(2),
    recentTransactions,
    patrimonyEvolution,
    investmentsOverview,
    accounts: activeAccounts
  };
}

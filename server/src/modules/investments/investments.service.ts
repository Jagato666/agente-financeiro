import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { INVESTMENTS_ACCOUNT_NAME } from "../accounts/accounts.service.js";

type AssetType =
  | "STOCK"
  | "REIT"
  | "FIXED_INCOME"
  | "CRYPTO"
  | "ETF"
  | "FUND"
  | "OTHER";

type OperationType = "BUY" | "SELL" | "DIVIDEND";

type OperationData = {
  type: OperationType;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  fees: number;
  operatedAt: Date;
  description?: string | null;
};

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

function formatInvestmentOpDescription(
  basePrefix: string,
  assetName: string,
  customDescription?: string | null
) {
  const trimmedName = assetName.trim();
  const trimmedCustom = customDescription?.trim() ?? "";

  if (!trimmedCustom) {
    return `${basePrefix} ${trimmedName}`;
  }

  if (trimmedCustom.toLowerCase().includes(trimmedName.toLowerCase())) {
    return trimmedCustom;
  }

  return `${basePrefix} ${trimmedName} — ${trimmedCustom}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function descriptionMatchesAssetName(
  description: string,
  assetName: string,
  otherLongerAssetNames: string[]
) {
  const normalizedDesc = description.trim();
  const trimmedName = assetName.trim();
  if (!trimmedName) return false;

  const lowerDesc = normalizedDesc.toLowerCase();
  const lowerName = trimmedName.toLowerCase();

  if (!lowerDesc.includes(lowerName)) {
    return false;
  }

  // Evita apagar por engano movimentações de outro investimento cujo nome é mais específico
  // (ex.: deletar "CDB" não deve apagar "Aporte em CDB Inter")
  for (const otherName of otherLongerAssetNames) {
    if (lowerDesc.includes(otherName.toLowerCase())) {
      return false;
    }
  }

  // Aceita quando o nome do investimento aparece delimitado por início/fim ou separadores comuns
  const boundaryRegex = new RegExp(
    `(?:^|[\\s:–—(→-])${escapeRegExp(trimmedName)}(?:$|[\\s.,;:!?()–—→-])`,
    "i"
  );
  return boundaryRegex.test(normalizedDesc) || lowerDesc === lowerName;
}

async function ensureInvestmentCategory(
  tx: Prisma.TransactionClient,
  userId: string,
  type: "INCOME" | "EXPENSE"
) {
  const name =
    type === "EXPENSE" ? "Investimentos" : "Investimentos / Rendimentos";
  const color = type === "EXPENSE" ? "#3b82f6" : "#14b8a6";

  return tx.category.upsert({
    where: {
      userId_name_type: {
        userId,
        name,
        type
      }
    },
    update: {},
    create: {
      userId,
      name,
      type,
      color
    }
  });
}

// Garantir a existência da conta automática protegida "Investimentos"
async function ensureInvestmentsAccount(
  tx: Prisma.TransactionClient,
  userId: string
) {
  const existing = await tx.account.findFirst({
    where: {
      userId,
      type: "INVESTMENT",
      name: {
        equals: INVESTMENTS_ACCOUNT_NAME,
        mode: "insensitive"
      }
    }
  });

  if (existing) {
    if (!existing.isActive) {
      return tx.account.update({
        where: { id: existing.id },
        data: { isActive: true, name: INVESTMENTS_ACCOUNT_NAME }
      });
    }
    return existing;
  }

  return tx.account.create({
    data: {
      name: INVESTMENTS_ACCOUNT_NAME,
      type: "INVESTMENT",
      openingBalance: "0.00",
      isActive: true,
      userId
    }
  });
}

// Sincronizar investimentos já existentes com a conta "Investimentos" caso ainda não exista
export async function syncExistingInvestmentsAccount(userId: string) {
  const activeAssets = await prisma.investmentAsset.findMany({
    where: {
      userId,
      isActive: true
    },
    include: {
      operations: {
        orderBy: [
          { operatedAt: "asc" },
          { createdAt: "asc" }
        ]
      }
    }
  });

  if (activeAssets.length === 0) {
    return;
  }

  const existingAccount = await prisma.account.findFirst({
    where: {
      userId,
      type: "INVESTMENT",
      name: {
        equals: INVESTMENTS_ACCOUNT_NAME,
        mode: "insensitive"
      }
    }
  });

  if (existingAccount) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    const invAccount = await ensureInvestmentsAccount(tx, userId);
    const invIncomeCat = await ensureInvestmentCategory(tx, userId, "INCOME");
    const invExpenseCat = await ensureInvestmentCategory(tx, userId, "EXPENSE");

    for (const asset of activeAssets) {
      for (const op of asset.operations) {
        const amount = new Prisma.Decimal(op.totalAmount);
        if (amount.lessThanOrEqualTo(0)) continue;

        const isOutflow = op.type === "SELL";
        const txType: "INCOME" | "EXPENSE" = isOutflow ? "EXPENSE" : "INCOME";
        const ledgerType: "CREDIT" | "DEBIT" = isOutflow ? "DEBIT" : "CREDIT";
        const basePrefix =
          op.type === "BUY"
            ? "Aporte em"
            : op.type === "DIVIDEND"
              ? "Rendimento de"
              : "Resgate de";
        const desc = formatInvestmentOpDescription(
          basePrefix,
          asset.name,
          op.description
        );

        const createdTx = await tx.transaction.create({
          data: {
            description: desc,
            amount: amount.toFixed(2),
            type: txType,
            status: "PAID",
            paidAt: op.operatedAt,
            userId,
            accountId: invAccount.id,
            categoryId: isOutflow ? invExpenseCat.id : invIncomeCat.id
          }
        });

        await tx.ledgerEntry.create({
          data: {
            type: ledgerType,
            amount: amount.toFixed(2),
            description: desc,
            occurredAt: op.operatedAt,
            userId,
            accountId: invAccount.id,
            transactionId: createdTx.id
          }
        });
      }
    }
  });
}

// Calcular os indicadores de um ativo (opcionalmente até uma data limite exclusiva)
function calculateAssetSummary(
  operations: {
    type: OperationType;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    fees: Prisma.Decimal;
    operatedAt?: Date;
  }[],
  cutoffExclusive?: Date
) {
  let quantity = new Prisma.Decimal(0);
  let investedAmount = new Prisma.Decimal(0);
  let totalBought = new Prisma.Decimal(0);
  let totalSold = new Prisma.Decimal(0);
  let dividends = new Prisma.Decimal(0);
  let realizedProfit = new Prisma.Decimal(0);

  for (const operation of operations) {
    if (cutoffExclusive && operation.operatedAt && operation.operatedAt >= cutoffExclusive) {
      break;
    }

    const amount = new Prisma.Decimal(operation.totalAmount);
    const fees = new Prisma.Decimal(operation.fees);

    if (operation.type === "BUY") {
      const purchaseCost = amount.plus(fees);

      quantity = quantity.plus(operation.quantity);
      investedAmount = investedAmount.plus(purchaseCost);
      totalBought = totalBought.plus(purchaseCost);
    }

    if (operation.type === "SELL") {
      const averageCost = quantity.equals(0)
        ? new Prisma.Decimal(0)
        : investedAmount.dividedBy(quantity);

      const soldQuantity = new Prisma.Decimal(operation.quantity);
      const costOfSoldAssets = averageCost.times(soldQuantity);
      const saleRevenue = amount.minus(fees);

      quantity = quantity.minus(soldQuantity);
      investedAmount = investedAmount.minus(costOfSoldAssets);
      totalSold = totalSold.plus(saleRevenue);

      realizedProfit = realizedProfit.plus(
        saleRevenue.minus(costOfSoldAssets)
      );
    }

    if (operation.type === "DIVIDEND") {
      dividends = dividends.plus(amount.minus(fees));
    }
  }

  if (quantity.lessThanOrEqualTo(0)) {
    quantity = new Prisma.Decimal(0);
    investedAmount = new Prisma.Decimal(0);
  }

  const averagePrice = quantity.equals(0)
    ? new Prisma.Decimal(0)
    : investedAmount.dividedBy(quantity);

  const totalYield = dividends.plus(realizedProfit);
  const currentValue = investedAmount.plus(totalYield);
  const baseForPercent = investedAmount.greaterThan(0)
    ? investedAmount
    : totalBought;
  const yieldPercentage = baseForPercent.greaterThan(0)
    ? Number(totalYield.dividedBy(baseForPercent).times(100).toFixed(2))
    : 0;

  return {
    quantity: quantity.toFixed(8),
    investedAmount: investedAmount.toFixed(2),
    averagePrice: averagePrice.toFixed(8),
    totalBought: totalBought.toFixed(2),
    totalSold: totalSold.toFixed(2),
    dividends: dividends.toFixed(2),
    realizedProfit: realizedProfit.toFixed(2),
    totalYield: totalYield.toFixed(2),
    currentValue: currentValue.toFixed(2),
    yieldPercentage,
    investedDecimal: investedAmount,
    yieldDecimal: totalYield,
    currentDecimal: currentValue
  };
}

// Buscar ativos com operações e resumo consolidado + série do gráfico
export async function getInvestmentsOverview(
  userId: string,
  referenceDate: Date = new Date()
) {
  await syncExistingInvestmentsAccount(userId);

  const assets = await prisma.investmentAsset.findMany({
    where: {
      userId,
      isActive: true
    },
    include: {
      operations: {
        orderBy: [
          { operatedAt: "asc" },
          { createdAt: "asc" }
        ]
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  let totalInvested = new Prisma.Decimal(0);
  let totalYield = new Prisma.Decimal(0);
  let totalBoughtAll = new Prisma.Decimal(0);

  const mappedAssets = assets.map((asset) => {
    const calc = calculateAssetSummary(asset.operations);
    totalInvested = totalInvested.plus(calc.investedDecimal);
    totalYield = totalYield.plus(calc.yieldDecimal);
    totalBoughtAll = totalBoughtAll.plus(new Prisma.Decimal(calc.totalBought));

    const {
      investedDecimal: _i,
      yieldDecimal: _y,
      currentDecimal: _c,
      ...publicCalc
    } = calc;

    return {
      ...asset,
      ...publicCalc,
      operationsCount: asset.operations.length
    };
  });

  const totalCurrentValue = totalInvested.plus(totalYield);
  const basePercent = totalInvested.greaterThan(0)
    ? totalInvested
    : totalBoughtAll;
  const yieldPercentage = basePercent.greaterThan(0)
    ? Number(totalYield.dividedBy(basePercent).times(100).toFixed(2))
    : 0;

  // Série mensal de evolução do investimento total (expande para todos os meses com operações, mantendo mês anterior)
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const currentMonthIndex = currentYear * 12 + currentMonth;
  const minAllowedMonthIndex = currentMonthIndex - 35;
  const maxAllowedFutureMonthIndex = currentMonthIndex + 36;

  let firstMonthIndex = currentMonthIndex - 11;
  let latestMonthIndex = currentMonthIndex;

  for (const asset of assets) {
    for (const op of asset.operations) {
      const idx = op.operatedAt.getFullYear() * 12 + op.operatedAt.getMonth();
      if (idx < firstMonthIndex && idx >= minAllowedMonthIndex) {
        firstMonthIndex = idx;
      }
      if (idx > latestMonthIndex && idx <= maxAllowedFutureMonthIndex) {
        latestMonthIndex = idx;
      }
    }
  }

  const totalMonths = latestMonthIndex - firstMonthIndex + 1;
  const previousMonthIndex = currentMonthIndex - 1;

  const buckets = Array.from({ length: totalMonths }, (_, index) => {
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
      label: `${shortMonth}/${shortYear}`,
      fullLabel: `${shortMonth}/${start.getFullYear()}`,
      start,
      end,
      isPreviousMonth: absMonthIndex === previousMonthIndex
    };
  });

  const chartSeries = buckets
    .map((bucket) => {
      let bucketInvested = new Prisma.Decimal(0);
      let bucketYield = new Prisma.Decimal(0);
      let hasActivity = false;

      for (const asset of assets) {
        if (
          asset.operations.some(
            (op) => op.operatedAt >= bucket.start && op.operatedAt < bucket.end
          )
        ) {
          hasActivity = true;
        }

        const calc = calculateAssetSummary(asset.operations, bucket.end);
        bucketInvested = bucketInvested.plus(calc.investedDecimal);
        bucketYield = bucketYield.plus(calc.yieldDecimal);
      }

      const bucketTotal = bucketInvested.plus(bucketYield);

      return {
        month: bucket.month,
        year: bucket.year,
        label: bucket.label,
        fullLabel: bucket.fullLabel,
        invested: bucketInvested.toFixed(2),
        yieldAmount: bucketYield.toFixed(2),
        totalValue: bucketTotal.toFixed(2),
        include: hasActivity || bucket.isPreviousMonth
      };
    })
    .filter((item) => item.include)
    .map(({ include: _inc, ...point }) => point);

  return {
    assets: mappedAssets,
    summary: {
      totalInvested: totalInvested.toFixed(2),
      totalYield: totalYield.toFixed(2),
      totalCurrentValue: totalCurrentValue.toFixed(2),
      yieldPercentage,
      assetsCount: mappedAssets.length,
      chartSeries
    }
  };
}

// Buscar ativos com operações (compatibilidade)
export async function getAssets(userId: string) {
  const { assets } = await getInvestmentsOverview(userId);
  return assets;
}

// Buscar um ativo específico
export async function getAsset(
  userId: string,
  assetId: string
) {
  const asset = await prisma.investmentAsset.findFirst({
    where: {
      id: assetId,
      userId
    },
    include: {
      operations: {
        orderBy: [
          { operatedAt: "asc" },
          { createdAt: "asc" }
        ]
      }
    }
  });

  if (!asset) {
    return null;
  }

  const {
    investedDecimal: _i,
    yieldDecimal: _y,
    currentDecimal: _c,
    ...publicCalc
  } = calculateAssetSummary(asset.operations);

  return {
    ...asset,
    ...publicCalc
  };
}

// Criar ativo (com aporte inicial opcional, livre ou retirando de uma conta)
export async function createAsset(
  userId: string,
  data: {
    name: string;
    ticker?: string | null;
    type: AssetType;
    description?: string | null;
    initialAmount?: number;
    accountId?: string | null;
    operatedAt?: Date | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.create({
      data: {
        name: data.name,
        ticker: data.ticker || null,
        type: data.type,
        description: data.description || null,
        userId
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "INVESTMENT_ASSET",
        entityId: asset.id,
        userId,
        details: {
          name: asset.name,
          ticker: asset.ticker,
          type: asset.type,
          description: asset.description
        }
      }
    });

    const invAccount = await ensureInvestmentsAccount(tx, userId);

    const initialAmount = data.initialAmount ?? 0;
    if (initialAmount > 0) {
      const effectiveDate = data.operatedAt ?? new Date();
      const opDescription = `Aporte inicial em ${asset.name}`;
      let sourceAccountName: string | null = null;

      if (data.accountId && data.accountId !== invAccount.id) {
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

        sourceAccountName = account.name;
        const invExpenseCategory = await ensureInvestmentCategory(
          tx,
          userId,
          "EXPENSE"
        );
        const sourceDesc = `${opDescription} → ${INVESTMENTS_ACCOUNT_NAME}`;

        const transaction = await tx.transaction.create({
          data: {
            description: sourceDesc,
            amount: initialAmount.toFixed(2),
            type: "EXPENSE",
            status: "PAID",
            paidAt: effectiveDate,
            userId,
            accountId: account.id,
            categoryId: invExpenseCategory.id
          }
        });

        await tx.ledgerEntry.create({
          data: {
            type: "DEBIT",
            amount: initialAmount.toFixed(2),
            description: sourceDesc,
            occurredAt: effectiveDate,
            userId,
            accountId: account.id,
            transactionId: transaction.id
          }
        });
      }

      const invIncomeCategory = await ensureInvestmentCategory(
        tx,
        userId,
        "INCOME"
      );
      const invDesc = sourceAccountName
        ? `${opDescription} (de ${sourceAccountName})`
        : opDescription;

      const invTransaction = await tx.transaction.create({
        data: {
          description: invDesc,
          amount: initialAmount.toFixed(2),
          type: "INCOME",
          status: "PAID",
          paidAt: effectiveDate,
          userId,
          accountId: invAccount.id,
          categoryId: invIncomeCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "CREDIT",
          amount: initialAmount.toFixed(2),
          description: invDesc,
          occurredAt: effectiveDate,
          userId,
          accountId: invAccount.id,
          transactionId: invTransaction.id
        }
      });

      await tx.investmentOperation.create({
        data: {
          type: "BUY",
          quantity: initialAmount.toFixed(8),
          unitPrice: "1.00000000",
          totalAmount: initialAmount.toFixed(2),
          fees: "0.00",
          operatedAt: effectiveDate,
          description: invDesc,
          assetId: asset.id
        }
      });
    }

    return asset;
  });
}

// Aportar valor em um investimento (valor livre ou retirando de uma conta escolhida)
export async function investInAsset(
  userId: string,
  assetId: string,
  data: {
    amount: number;
    accountId?: string | null;
    operatedAt?: Date | null;
    description?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      }
    });

    if (!asset) {
      throw new Error("Investimento não encontrado ou inativo.");
    }

    const invAccount = await ensureInvestmentsAccount(tx, userId);
    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription = formatInvestmentOpDescription(
      "Aporte em",
      asset.name,
      data.description
    );
    let sourceAccountName: string | null = null;

    if (data.accountId && data.accountId !== invAccount.id) {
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

      sourceAccountName = account.name;
      const invExpenseCategory = await ensureInvestmentCategory(
        tx,
        userId,
        "EXPENSE"
      );
      const sourceDesc = `${opDescription} → ${INVESTMENTS_ACCOUNT_NAME}`;

      const transaction = await tx.transaction.create({
        data: {
          description: sourceDesc,
          amount: data.amount.toFixed(2),
          type: "EXPENSE",
          status: "PAID",
          paidAt: effectiveDate,
          userId,
          accountId: account.id,
          categoryId: invExpenseCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "DEBIT",
          amount: data.amount.toFixed(2),
          description: sourceDesc,
          occurredAt: effectiveDate,
          userId,
          accountId: account.id,
          transactionId: transaction.id
        }
      });
    }

    const invIncomeCategory = await ensureInvestmentCategory(
      tx,
      userId,
      "INCOME"
    );
    const invDesc = sourceAccountName
      ? `${opDescription} (de ${sourceAccountName})`
      : opDescription;

    const invTransaction = await tx.transaction.create({
      data: {
        description: invDesc,
        amount: data.amount.toFixed(2),
        type: "INCOME",
        status: "PAID",
        paidAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        categoryId: invIncomeCategory.id
      }
    });

    await tx.ledgerEntry.create({
      data: {
        type: "CREDIT",
        amount: data.amount.toFixed(2),
        description: invDesc,
        occurredAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        transactionId: invTransaction.id
      }
    });

    const operation = await tx.investmentOperation.create({
      data: {
        type: "BUY",
        quantity: data.amount.toFixed(8),
        unitPrice: "1.00000000",
        totalAmount: data.amount.toFixed(2),
        fees: "0.00",
        operatedAt: effectiveDate,
        description: invDesc,
        assetId: asset.id
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "INVESTMENT_OPERATION",
        entityId: operation.id,
        userId,
        details: {
          assetId: asset.id,
          assetName: asset.name,
          type: "BUY",
          totalAmount: data.amount.toFixed(2),
          accountId: data.accountId ?? null,
          description: opDescription
        }
      }
    });

    return operation;
  });
}

// Registrar rendimento (dividendos, juros ou valorização recebida)
export async function recordAssetYield(
  userId: string,
  assetId: string,
  data: {
    amount: number;
    operatedAt?: Date | null;
    description?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      }
    });

    if (!asset) {
      throw new Error("Investimento não encontrado ou inativo.");
    }

    const invAccount = await ensureInvestmentsAccount(tx, userId);
    const invIncomeCategory = await ensureInvestmentCategory(
      tx,
      userId,
      "INCOME"
    );

    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription = formatInvestmentOpDescription(
      "Rendimento de",
      asset.name,
      data.description
    );

    const invTransaction = await tx.transaction.create({
      data: {
        description: opDescription,
        amount: data.amount.toFixed(2),
        type: "INCOME",
        status: "PAID",
        paidAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        categoryId: invIncomeCategory.id
      }
    });

    await tx.ledgerEntry.create({
      data: {
        type: "CREDIT",
        amount: data.amount.toFixed(2),
        description: opDescription,
        occurredAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        transactionId: invTransaction.id
      }
    });

    const operation = await tx.investmentOperation.create({
      data: {
        type: "DIVIDEND",
        quantity: "0",
        unitPrice: "0",
        totalAmount: data.amount.toFixed(2),
        fees: "0.00",
        operatedAt: effectiveDate,
        description: opDescription,
        assetId: asset.id
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "INVESTMENT_OPERATION",
        entityId: operation.id,
        userId,
        details: {
          assetId: asset.id,
          assetName: asset.name,
          type: "DIVIDEND",
          totalAmount: data.amount.toFixed(2),
          description: opDescription
        }
      }
    });

    return operation;
  });
}

// Resetar rendimentos (remove operações de rendimento/dividendos do investimento)
export async function resetAssetYield(
  userId: string,
  assetId: string
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      }
    });

    if (!asset) {
      return null;
    }

    const dividendOps = await tx.investmentOperation.findMany({
      where: {
        assetId: asset.id,
        type: "DIVIDEND"
      }
    });

    let totalRemovedYield = new Prisma.Decimal(0);
    for (const op of dividendOps) {
      totalRemovedYield = totalRemovedYield.plus(
        new Prisma.Decimal(op.totalAmount).minus(op.fees)
      );
    }

    const result = await tx.investmentOperation.deleteMany({
      where: {
        assetId: asset.id,
        type: "DIVIDEND"
      }
    });

    if (totalRemovedYield.greaterThan(0)) {
      const invAccount = await ensureInvestmentsAccount(tx, userId);
      const invExpenseCategory = await ensureInvestmentCategory(
        tx,
        userId,
        "EXPENSE"
      );
      const resetDesc = `Reset de rendimento: ${asset.name}`;
      const now = new Date();

      const resetTx = await tx.transaction.create({
        data: {
          description: resetDesc,
          amount: totalRemovedYield.toFixed(2),
          type: "EXPENSE",
          status: "PAID",
          paidAt: now,
          userId,
          accountId: invAccount.id,
          categoryId: invExpenseCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "DEBIT",
          amount: totalRemovedYield.toFixed(2),
          description: resetDesc,
          occurredAt: now,
          userId,
          accountId: invAccount.id,
          transactionId: resetTx.id
        }
      });
    }

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "INVESTMENT_OPERATION",
        entityId: asset.id,
        userId,
        details: {
          action: "RESET_YIELD",
          assetId: asset.id,
          assetName: asset.name,
          removedOperations: result.count
        }
      }
    });

    return { removedOperations: result.count };
  });
}

// Resgatar valor investido (opcionalmente creditando em uma conta escolhida)
export async function redeemFromAsset(
  userId: string,
  assetId: string,
  data: {
    amount: number;
    accountId?: string | null;
    operatedAt?: Date | null;
    description?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      },
      include: {
        operations: {
          orderBy: [
            { operatedAt: "asc" },
            { createdAt: "asc" }
          ]
        }
      }
    });

    if (!asset) {
      throw new Error("Investimento não encontrado ou inativo.");
    }

    const summary = calculateAssetSummary(asset.operations);
    const requested = new Prisma.Decimal(data.amount);

    if (requested.greaterThan(summary.investedDecimal)) {
      throw new Error(
        `O valor de resgate (R$ ${requested.toFixed(2)}) não pode ser maior que o capital investido disponível (R$ ${summary.investedDecimal.toFixed(2)}).`
      );
    }

    const currentQty = new Prisma.Decimal(summary.quantity);
    const avgCost = currentQty.equals(0)
      ? new Prisma.Decimal(1)
      : summary.investedDecimal.dividedBy(currentQty);
    const qtyToSell = avgCost.equals(0)
      ? requested
      : Prisma.Decimal.min(currentQty, requested.dividedBy(avgCost));

    const invAccount = await ensureInvestmentsAccount(tx, userId);
    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription = formatInvestmentOpDescription(
      "Resgate de",
      asset.name,
      data.description
    );
    let destinationAccountName: string | null = null;

    if (data.accountId && data.accountId !== invAccount.id) {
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

      destinationAccountName = account.name;
      const invIncomeCategory = await ensureInvestmentCategory(
        tx,
        userId,
        "INCOME"
      );
      const destDesc = `${opDescription} (de ${INVESTMENTS_ACCOUNT_NAME} → ${account.name})`;

      const transaction = await tx.transaction.create({
        data: {
          description: destDesc,
          amount: data.amount.toFixed(2),
          type: "INCOME",
          status: "PAID",
          paidAt: effectiveDate,
          userId,
          accountId: account.id,
          categoryId: invIncomeCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "CREDIT",
          amount: data.amount.toFixed(2),
          description: destDesc,
          occurredAt: effectiveDate,
          userId,
          accountId: account.id,
          transactionId: transaction.id
        }
      });
    }

    const invExpenseCategory = await ensureInvestmentCategory(
      tx,
      userId,
      "EXPENSE"
    );
    const invRedeemDesc = destinationAccountName
      ? `${opDescription} → ${destinationAccountName}`
      : opDescription;

    const invTransaction = await tx.transaction.create({
      data: {
        description: invRedeemDesc,
        amount: data.amount.toFixed(2),
        type: "EXPENSE",
        status: "PAID",
        paidAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        categoryId: invExpenseCategory.id
      }
    });

    await tx.ledgerEntry.create({
      data: {
        type: "DEBIT",
        amount: data.amount.toFixed(2),
        description: invRedeemDesc,
        occurredAt: effectiveDate,
        userId,
        accountId: invAccount.id,
        transactionId: invTransaction.id
      }
    });

    const operation = await tx.investmentOperation.create({
      data: {
        type: "SELL",
        quantity: qtyToSell.toFixed(8),
        unitPrice: avgCost.toFixed(8),
        totalAmount: data.amount.toFixed(2),
        fees: "0.00",
        operatedAt: effectiveDate,
        description: invRedeemDesc,
        assetId: asset.id
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "INVESTMENT_OPERATION",
        entityId: operation.id,
        userId,
        details: {
          assetId: asset.id,
          assetName: asset.name,
          type: "SELL",
          totalAmount: data.amount.toFixed(2),
          accountId: data.accountId ?? null,
          description: opDescription
        }
      }
    });

    return operation;
  });
}

// Atualizar ativo
export async function updateAsset(
  userId: string,
  assetId: string,
  data: {
    name?: string;
    ticker?: string | null;
    type?: AssetType;
    description?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      }
    });

    if (!asset) {
      return null;
    }

    const updatedAsset = await tx.investmentAsset.update({
      where: {
        id: asset.id
      },
      data
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "INVESTMENT_ASSET",
        entityId: asset.id,
        userId,
        details: {
          before: {
            name: asset.name,
            ticker: asset.ticker,
            type: asset.type,
            description: asset.description
          },
          after: {
            name: updatedAsset.name,
            ticker: updatedAsset.ticker,
            type: updatedAsset.type,
            description: updatedAsset.description
          }
        }
      }
    });

    return updatedAsset;
  });
}

// Desativar ativo
export async function deactivateAsset(
  userId: string,
  assetId: string
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      },
      include: {
        operations: {
          orderBy: [
            { operatedAt: "asc" },
            { createdAt: "asc" }
          ]
        }
      }
    });

    if (!asset) {
      return false;
    }

    await tx.investmentAsset.update({
      where: {
        id: asset.id
      },
      data: {
        isActive: false
      }
    });

    // Deletar todas as movimentações (e lançamentos no ledger) da conta automática Investimentos
    // vinculadas ao nome deste investimento
    const invAccount = await tx.account.findFirst({
      where: {
        userId,
        type: "INVESTMENT",
        name: {
          equals: INVESTMENTS_ACCOUNT_NAME,
          mode: "insensitive"
        }
      }
    });

    let deletedTransactionsCount = 0;

    if (invAccount) {
      const otherAssets = await tx.investmentAsset.findMany({
        where: {
          userId,
          id: { not: asset.id }
        },
        select: { name: true }
      });

      const otherLongerNames = otherAssets
        .map((item) => item.name.trim())
        .filter(
          (otherName) =>
            otherName.length > asset.name.trim().length &&
            otherName.toLowerCase().includes(asset.name.trim().toLowerCase())
        );

      const exactOpDescriptions = new Set(
        asset.operations
          .map((op) => op.description?.trim().toLowerCase())
          .filter((desc): desc is string => Boolean(desc))
      );

      const invAccountTransactions = await tx.transaction.findMany({
        where: {
          userId,
          accountId: invAccount.id
        },
        select: {
          id: true,
          description: true
        }
      });

      const txIdsToDelete = invAccountTransactions
        .filter((txItem) => {
          const normalized = txItem.description.trim().toLowerCase();
          if (exactOpDescriptions.has(normalized)) {
            return true;
          }
          return descriptionMatchesAssetName(
            txItem.description,
            asset.name,
            otherLongerNames
          );
        })
        .map((txItem) => txItem.id);

      if (txIdsToDelete.length > 0) {
        await tx.ledgerEntry.updateMany({
          where: {
            userId,
            transactionId: { in: txIdsToDelete },
            reversesEntryId: { not: null }
          },
          data: {
            reversesEntryId: null
          }
        });

        await tx.ledgerEntry.deleteMany({
          where: {
            userId,
            transactionId: { in: txIdsToDelete }
          }
        });

        const delRes = await tx.transaction.deleteMany({
          where: {
            userId,
            id: { in: txIdsToDelete }
          }
        });

        deletedTransactionsCount = delRes.count;
      }
    }

    await tx.auditLog.create({
      data: {
        action: "DELETE",
        entityType: "INVESTMENT_ASSET",
        entityId: asset.id,
        userId,
        details: {
          action: "DEACTIVATE_AND_CLEAN_INVESTMENTS_ACCOUNT",
          name: asset.name,
          ticker: asset.ticker,
          previousStatus: asset.isActive,
          newStatus: false,
          deletedInvestmentsAccountTransactions: deletedTransactionsCount
        }
      }
    });

    return true;
  });
}

// Listar operações de um ativo
export async function getAssetOperations(
  userId: string,
  assetId: string
) {
  const asset = await prisma.investmentAsset.findFirst({
    where: {
      id: assetId,
      userId
    }
  });

  if (!asset) {
    return null;
  }

  return prisma.investmentOperation.findMany({
    where: {
      assetId
    },
    orderBy: [
      { operatedAt: "desc" },
      { createdAt: "desc" }
    ]
  });
}

// Validar se as vendas respeitam a quantidade disponível
function validateOperations(
  operations: {
    type: OperationType;
    quantity: Prisma.Decimal;
  }[]
) {
  let availableQuantity = new Prisma.Decimal(0);

  for (const operation of operations) {
    if (operation.type === "BUY") {
      availableQuantity = availableQuantity.plus(
        operation.quantity
      );
    }

    if (operation.type === "SELL") {
      availableQuantity = availableQuantity.minus(
        operation.quantity
      );

      if (availableQuantity.lessThan(0)) {
        throw new Error(
          "A quantidade vendida é maior que a quantidade disponível na carteira."
        );
      }
    }
  }
}

// Registrar operação detalhada
export async function createOperation(
  userId: string,
  assetId: string,
  data: OperationData
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.findFirst({
      where: {
        id: assetId,
        userId,
        isActive: true
      }
    });

    if (!asset) {
      throw new Error("Ativo não encontrado ou inativo.");
    }

    const existingOperations =
      await tx.investmentOperation.findMany({
        where: {
          assetId
        },
        orderBy: [
          { operatedAt: "asc" },
          { createdAt: "asc" }
        ]
      });

    const operationsToValidate = [
      ...existingOperations.map((operation) => ({
        type: operation.type as OperationType,
        quantity: operation.quantity,
        operatedAt: operation.operatedAt,
        createdAt: operation.createdAt
      })),
      {
        type: data.type,
        quantity: new Prisma.Decimal(data.quantity),
        operatedAt: data.operatedAt,
        createdAt: new Date()
      }
    ].sort((a, b) => {
      const dateDifference =
        a.operatedAt.getTime() - b.operatedAt.getTime();

      if (dateDifference !== 0) {
        return dateDifference;
      }

      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    validateOperations(operationsToValidate);

    const operation = await tx.investmentOperation.create({
      data: {
        type: data.type,
        quantity: data.quantity,
        unitPrice: data.unitPrice,
        totalAmount: data.totalAmount.toFixed(2),
        fees: data.fees.toFixed(2),
        operatedAt: data.operatedAt,
        description: data.description,
        assetId
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "INVESTMENT_OPERATION",
        entityId: operation.id,
        userId,
        details: {
          assetId: asset.id,
          assetName: asset.name,
          assetTicker: asset.ticker,
          type: operation.type,
          quantity: operation.quantity.toString(),
          unitPrice: operation.unitPrice.toString(),
          totalAmount: operation.totalAmount.toFixed(2),
          fees: operation.fees.toFixed(2),
          operatedAt: operation.operatedAt.toISOString(),
          description: operation.description
        }
      }
    });

    return operation;
  });
}

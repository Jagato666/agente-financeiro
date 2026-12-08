import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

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

  // Série mensal de evolução do investimento total (últimos 12 meses, mantendo meses com atividade + mês anterior)
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const totalMonths = 12;

  const buckets = Array.from({ length: totalMonths }, (_, index) => {
    const offset = index - (totalMonths - 1);
    const start = new Date(currentYear, currentMonth + offset, 1, 0, 0, 0, 0);
    const end = new Date(currentYear, currentMonth + offset + 1, 1, 0, 0, 0, 0);
    const shortMonth = MONTH_SHORT_NAMES[start.getMonth()];
    const shortYear = String(start.getFullYear()).slice(-2);

    return {
      month: start.getMonth() + 1,
      year: start.getFullYear(),
      label: `${shortMonth}/${shortYear}`,
      fullLabel: `${shortMonth}/${start.getFullYear()}`,
      start,
      end,
      isPreviousMonth: index === totalMonths - 2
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

    const initialAmount = data.initialAmount ?? 0;
    if (initialAmount > 0) {
      const effectiveDate = data.operatedAt ?? new Date();
      const opDescription = `Aporte inicial em ${asset.name}`;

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

        const invCategory = await ensureInvestmentCategory(tx, userId, "EXPENSE");

        const transaction = await tx.transaction.create({
          data: {
            description: opDescription,
            amount: initialAmount.toFixed(2),
            type: "EXPENSE",
            status: "PAID",
            paidAt: effectiveDate,
            userId,
            accountId: account.id,
            categoryId: invCategory.id
          }
        });

        await tx.ledgerEntry.create({
          data: {
            type: "DEBIT",
            amount: initialAmount.toFixed(2),
            description: opDescription,
            occurredAt: effectiveDate,
            userId,
            accountId: account.id,
            transactionId: transaction.id
          }
        });
      }

      await tx.investmentOperation.create({
        data: {
          type: "BUY",
          quantity: initialAmount.toFixed(8),
          unitPrice: "1.00000000",
          totalAmount: initialAmount.toFixed(2),
          fees: "0.00",
          operatedAt: effectiveDate,
          description: opDescription,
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

    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription =
      data.description && data.description.trim().length > 0
        ? data.description.trim()
        : `Aporte em ${asset.name}`;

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

      const invCategory = await ensureInvestmentCategory(tx, userId, "EXPENSE");

      const transaction = await tx.transaction.create({
        data: {
          description: opDescription,
          amount: data.amount.toFixed(2),
          type: "EXPENSE",
          status: "PAID",
          paidAt: effectiveDate,
          userId,
          accountId: account.id,
          categoryId: invCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "DEBIT",
          amount: data.amount.toFixed(2),
          description: opDescription,
          occurredAt: effectiveDate,
          userId,
          accountId: account.id,
          transactionId: transaction.id
        }
      });
    }

    const operation = await tx.investmentOperation.create({
      data: {
        type: "BUY",
        quantity: data.amount.toFixed(8),
        unitPrice: "1.00000000",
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

    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription =
      data.description && data.description.trim().length > 0
        ? data.description.trim()
        : `Rendimento de ${asset.name}`;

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

    const result = await tx.investmentOperation.deleteMany({
      where: {
        assetId: asset.id,
        type: "DIVIDEND"
      }
    });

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

    const effectiveDate = data.operatedAt ?? new Date();
    const opDescription =
      data.description && data.description.trim().length > 0
        ? data.description.trim()
        : `Resgate de ${asset.name}`;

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

      const invCategory = await ensureInvestmentCategory(tx, userId, "INCOME");

      const transaction = await tx.transaction.create({
        data: {
          description: opDescription,
          amount: data.amount.toFixed(2),
          type: "INCOME",
          status: "PAID",
          paidAt: effectiveDate,
          userId,
          accountId: account.id,
          categoryId: invCategory.id
        }
      });

      await tx.ledgerEntry.create({
        data: {
          type: "CREDIT",
          amount: data.amount.toFixed(2),
          description: opDescription,
          occurredAt: effectiveDate,
          userId,
          accountId: account.id,
          transactionId: transaction.id
        }
      });
    }

    const operation = await tx.investmentOperation.create({
      data: {
        type: "SELL",
        quantity: qtyToSell.toFixed(8),
        unitPrice: avgCost.toFixed(8),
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

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "INVESTMENT_ASSET",
        entityId: asset.id,
        userId,
        details: {
          action: "DEACTIVATE",
          name: asset.name,
          ticker: asset.ticker,
          previousStatus: asset.isActive,
          newStatus: false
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

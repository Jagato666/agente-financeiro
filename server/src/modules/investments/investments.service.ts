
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

// Calcular os indicadores de um ativo
function calculateAssetSummary(
  operations: {
    type: OperationType;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    fees: Prisma.Decimal;
  }[]
) {
  let quantity = new Prisma.Decimal(0);
  let investedAmount = new Prisma.Decimal(0);
  let totalBought = new Prisma.Decimal(0);
  let totalSold = new Prisma.Decimal(0);
  let dividends = new Prisma.Decimal(0);
  let realizedProfit = new Prisma.Decimal(0);

  for (const operation of operations) {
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

  if (quantity.equals(0)) {
    investedAmount = new Prisma.Decimal(0);
  }

  const averagePrice = quantity.equals(0)
    ? new Prisma.Decimal(0)
    : investedAmount.dividedBy(quantity);

  return {
    quantity: quantity.toFixed(8),
    investedAmount: investedAmount.toFixed(2),
    averagePrice: averagePrice.toFixed(8),
    totalBought: totalBought.toFixed(2),
    totalSold: totalSold.toFixed(2),
    dividends: dividends.toFixed(2),
    realizedProfit: realizedProfit.toFixed(2)
  };
}

// Buscar ativos com operações
export async function getAssets(userId: string) {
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

  return assets.map((asset) => ({
    ...asset,
    ...calculateAssetSummary(asset.operations)
  }));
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

  return {
    ...asset,
    ...calculateAssetSummary(asset.operations)
  };
}

// Criar ativo
export async function createAsset(
  userId: string,
  data: {
    name: string;
    ticker?: string | null;
    type: AssetType;
    description?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const asset = await tx.investmentAsset.create({
      data: {
        name: data.name,
        ticker: data.ticker,
        type: data.type,
        description: data.description,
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

    return asset;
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

// Registrar operação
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

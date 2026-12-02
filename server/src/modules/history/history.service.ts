
import { prisma } from "../../config/database.js";
import { Prisma } from "@prisma/client";

// Registrar uma ação no histórico
export async function createHistoryEntry(data: {
  userId: string;
  action:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "PAY"
    | "CANCEL"
    | "REVERSE"
    | "TRANSFER";
  entityType: string;
  entityId: string;
  details?: Prisma.InputJsonValue;
}) {
  return prisma.auditLog.create({
    data: {
      userId: data.userId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      details: data.details
    }
  });
}

// Consultar histórico do usuário
export async function getHistory(
  userId: string,
  filters: {
    action?: string;
    entityType?: string;
    startDate?: Date;
    endDate?: Date;
    page: number;
    limit: number;
  }
) {
  const where: Prisma.AuditLogWhereInput = {
    userId,

    ...(filters.action && {
      action: filters.action as
        | "CREATE"
        | "UPDATE"
        | "DELETE"
        | "PAY"
        | "CANCEL"
        | "REVERSE"
        | "TRANSFER"
    }),

    ...(filters.entityType && {
      entityType: filters.entityType
    }),

    ...(filters.startDate || filters.endDate
      ? {
          createdAt: {
            ...(filters.startDate && {
              gte: filters.startDate
            }),
            ...(filters.endDate && {
              lte: filters.endDate
            })
          }
        }
      : {})
  };

  const skip = (filters.page - 1) * filters.limit;

  const [history, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: {
        createdAt: "desc"
      },
      skip,
      take: filters.limit
    }),

    prisma.auditLog.count({
      where
    })
  ]);

  return {
    history,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit)
    }
  };
}

// Consultar histórico de um registro específico
export async function getEntityHistory(
  userId: string,
  entityType: string,
  entityId: string
) {
  return prisma.auditLog.findMany({
    where: {
      userId,
      entityType,
      entityId
    },
    orderBy: {
      createdAt: "desc"
    }
  });
}

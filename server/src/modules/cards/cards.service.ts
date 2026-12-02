
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

// Listar cartões do usuário
export async function getCards(userId: string) {
  return prisma.creditCard.findMany({
    where: {
      userId,
      isActive: true
    },
    include: {
      invoices: {
        orderBy: [
          { referenceYear: "desc" },
          { referenceMonth: "desc" }
        ],
        take: 3
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });
}

// Cadastrar cartão
export async function createCard(
  userId: string,
  data: {
    name: string;
    brand?: string | null;
    creditLimit: number;
    closingDay: number;
    dueDay: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.create({
      data: {
        name: data.name,
        brand: data.brand,
        creditLimit: data.creditLimit.toFixed(2),
        closingDay: data.closingDay,
        dueDay: data.dueDay,
        userId
      }
    });

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "CREDIT_CARD",
        entityId: card.id,
        userId,
        details: {
          name: card.name,
          brand: card.brand,
          creditLimit: card.creditLimit.toFixed(2),
          closingDay: card.closingDay,
          dueDay: card.dueDay
        }
      }
    });

    return card;
  });
}

// Atualizar cartão
export async function updateCard(
  userId: string,
  cardId: string,
  data: {
    name?: string;
    brand?: string | null;
    creditLimit?: number;
    closingDay?: number;
    dueDay?: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.findFirst({
      where: {
        id: cardId,
        userId,
        isActive: true
      }
    });

    if (!card) return null;

    const updatedCard = await tx.creditCard.update({
      where: {
        id: card.id
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.brand !== undefined && { brand: data.brand }),
        ...(data.creditLimit !== undefined && {
          creditLimit: data.creditLimit.toFixed(2)
        }),
        ...(data.closingDay !== undefined && {
          closingDay: data.closingDay
        }),
        ...(data.dueDay !== undefined && {
          dueDay: data.dueDay
        })
      }
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "CREDIT_CARD",
        entityId: card.id,
        userId,
        details: {
          before: {
            name: card.name,
            brand: card.brand,
            creditLimit: card.creditLimit.toFixed(2),
            closingDay: card.closingDay,
            dueDay: card.dueDay
          },
          after: {
            name: updatedCard.name,
            brand: updatedCard.brand,
            creditLimit: updatedCard.creditLimit.toFixed(2),
            closingDay: updatedCard.closingDay,
            dueDay: updatedCard.dueDay
          }
        }
      }
    });

    return updatedCard;
  });
}

// Desativar cartão
export async function deactivateCard(
  userId: string,
  cardId: string
) {
  return prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.findFirst({
      where: {
        id: cardId,
        userId,
        isActive: true
      }
    });

    if (!card) return false;

    await tx.creditCard.update({
      where: {
        id: card.id
      },
      data: {
        isActive: false
      }
    });

    await tx.auditLog.create({
      data: {
        action: "UPDATE",
        entityType: "CREDIT_CARD",
        entityId: card.id,
        userId,
        details: {
          action: "DEACTIVATE",
          name: card.name,
          previousStatus: card.isActive,
          newStatus: false
        }
      }
    });

    return true;
  });
}

// Calcular datas da fatura
function getInvoiceDates(
  year: number,
  month: number,
  closingDay: number,
  dueDay: number
) {
  const closingMonth = month - 1;

  const lastClosingDay = new Date(
    Date.UTC(year, closingMonth + 1, 0)
  ).getUTCDate();

  const closingDate = new Date(
    Date.UTC(
      year,
      closingMonth,
      Math.min(closingDay, lastClosingDay),
      12
    )
  );

  const dueMonth =
    dueDay <= closingDay ? closingMonth + 1 : closingMonth;

  const dueYear = year + Math.floor(dueMonth / 12);
  const normalizedDueMonth = dueMonth % 12;

  const lastDueDay = new Date(
    Date.UTC(dueYear, normalizedDueMonth + 1, 0)
  ).getUTCDate();

  const dueDate = new Date(
    Date.UTC(
      dueYear,
      normalizedDueMonth,
      Math.min(dueDay, lastDueDay),
      12
    )
  );

  return { closingDate, dueDate };
}

// Determinar a fatura da primeira parcela
function getFirstInvoice(
  purchaseDate: Date,
  closingDay: number
) {
  let month = purchaseDate.getUTCMonth() + 1;
  let year = purchaseDate.getUTCFullYear();

  // No próprio dia do fechamento, a compra ainda entra nesta fatura
  if (purchaseDate.getUTCDate() > closingDay) {
    month++;

    if (month > 12) {
      month = 1;
      year++;
    }
  }

  return { month, year };
}

// Criar compra e gerar parcelas nas faturas
export async function createCardPurchase(
  userId: string,
  cardId: string,
  data: {
    description: string;
    totalAmount: number;
    installments: number;
    purchaseDate?: Date;
  }
) {
  return prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.findFirst({
      where: {
        id: cardId,
        userId,
        isActive: true
      }
    });

    if (!card) {
      throw new Error("Cartão não encontrado ou inativo.");
    }

    const purchaseDate = data.purchaseDate ?? new Date();

    const totalCents = Math.round(data.totalAmount * 100);
    const baseCents = Math.floor(totalCents / data.installments);
    const remainder = totalCents % data.installments;

    const purchase = await tx.cardPurchase.create({
      data: {
        description: data.description,
        totalAmount: new Prisma.Decimal(
          totalCents.toString()
        ).dividedBy(100),
        installments: data.installments,
        purchaseDate,
        cardId: card.id
      }
    });

    const firstInvoice = getFirstInvoice(
      purchaseDate,
      card.closingDay
    );

    const createdInstallments = [];

    for (let index = 0; index < data.installments; index++) {
      let referenceMonth = firstInvoice.month + index;
      let referenceYear = firstInvoice.year;

      while (referenceMonth > 12) {
        referenceMonth -= 12;
        referenceYear++;
      }

      const { closingDate, dueDate } = getInvoiceDates(
        referenceYear,
        referenceMonth,
        card.closingDay,
        card.dueDay
      );

      const installmentCents =
        baseCents + (index < remainder ? 1 : 0);

      const installmentAmount = new Prisma.Decimal(
        installmentCents.toString()
      ).dividedBy(100);

      const invoice = await tx.invoice.upsert({
        where: {
          cardId_referenceMonth_referenceYear: {
            cardId: card.id,
            referenceMonth,
            referenceYear
          }
        },
        create: {
          referenceMonth,
          referenceYear,
          totalAmount: installmentAmount,
          status: "OPEN",
          closingDate,
          dueDate,
          cardId: card.id
        },
        update: {
          totalAmount: {
            increment: installmentAmount
          }
        }
      });

      if (invoice.status !== "OPEN") {
        throw new Error(
          "Não é possível adicionar compras a uma fatura fechada ou paga."
        );
      }

      const installment = await tx.cardInstallment.create({
        data: {
          installmentNumber: index + 1,
          amount: installmentAmount,
          dueDate,
          status: "PENDING",
          purchaseId: purchase.id,
          invoiceId: invoice.id
        }
      });

      createdInstallments.push(installment);
    }

    await tx.auditLog.create({
      data: {
        action: "CREATE",
        entityType: "CARD_PURCHASE",
        entityId: purchase.id,
        userId,
        details: {
          cardId: card.id,
          cardName: card.name,
          description: purchase.description,
          totalAmount: purchase.totalAmount.toFixed(2),
          installments: purchase.installments,
          purchaseDate: purchase.purchaseDate.toISOString(),
          installmentAmounts: createdInstallments.map(
            (installment) => installment.amount.toFixed(2)
          )
        }
      }
    });

    return {
      ...purchase,
      installmentsData: createdInstallments
    };
  });
}

// Listar compras de um cartão
export async function getCardPurchases(
  userId: string,
  cardId: string
) {
  const card = await prisma.creditCard.findFirst({
    where: {
      id: cardId,
      userId
    }
  });

  if (!card) {
    throw new Error("Cartão não encontrado.");
  }

  return prisma.cardPurchase.findMany({
    where: {
      cardId,
      status: "ACTIVE"
    },
    include: {
      installmentsData: {
        include: {
          invoice: true
        },
        orderBy: {
          installmentNumber: "asc"
        }
      }
    },
    orderBy: {
      purchaseDate: "desc"
    }
  });
}

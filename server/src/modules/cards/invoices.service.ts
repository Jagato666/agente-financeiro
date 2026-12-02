
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

// Listar faturas do usuário
export async function getInvoices(userId: string) {
  return prisma.invoice.findMany({
    where: {
      card: { userId }
    },
    include: {
      card: {
        select: {
          id: true,
          name: true,
          brand: true
        }
      },
      installments: {
        include: {
          purchase: {
            select: {
              id: true,
              description: true,
              purchaseDate: true
            }
          }
        },
        orderBy: {
          installmentNumber: "asc"
        }
      }
    },
    orderBy: [
      { referenceYear: "desc" },
      { referenceMonth: "desc" }
    ]
  });
}

// Consultar uma fatura específica
export async function getInvoice(
  userId: string,
  invoiceId: string
) {
  return prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      card: { userId }
    },
    include: {
      card: true,
      installments: {
        include: {
          purchase: true
        },
        orderBy: {
          installmentNumber: "asc"
        }
      }
    }
  });
}

// Fechar fatura
export async function closeInvoice(
  userId: string,
  invoiceId: string
) {
  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      card: { userId }
    }
  });

  if (!invoice) {
    throw new Error("Fatura não encontrada.");
  }

  if (invoice.status !== "OPEN") {
    throw new Error("Esta fatura não está aberta.");
  }

  return prisma.invoice.update({
    where: {
      id: invoice.id
    },
    data: {
      status: "CLOSED"
    }
  });
}

// Pagar fatura
export async function payInvoice(
  userId: string,
  invoiceId: string,
  accountId: string
) {
  return prisma.$transaction(async (tx) => {
    // Buscar fatura pertencente ao usuário
    const invoice = await tx.invoice.findFirst({
      where: {
        id: invoiceId,
        card: {
          userId
        }
      },
      include: {
        card: true
      }
    });

    if (!invoice) {
      throw new Error("Fatura não encontrada.");
    }

    if (invoice.status === "PAID") {
      throw new Error("Esta fatura já foi paga.");
    }

    if (invoice.status !== "CLOSED") {
      throw new Error("Feche a fatura antes de realizar o pagamento.");
    }

    // Buscar conta bancária
    const account = await tx.account.findFirst({
      where: {
        id: accountId,
        userId,
        isActive: true
      }
    });

    if (!account) {
      throw new Error("Conta bancária não encontrada ou inativa.");
    }

    const paymentAmount = new Prisma.Decimal(invoice.totalAmount);

    if (paymentAmount.lessThanOrEqualTo(0)) {
      throw new Error("O valor da fatura precisa ser maior que zero.");
    }

    // Calcular saldo atual da conta pelo livro-razão
    const entries = await tx.ledgerEntry.findMany({
      where: {
        accountId: account.id,
        userId
      },
      select: {
        type: true,
        amount: true
      }
    });

    let balance = new Prisma.Decimal(0);

    for (const entry of entries) {
      if (entry.type === "CREDIT") {
        balance = balance.plus(entry.amount);
      }

      if (entry.type === "DEBIT") {
        balance = balance.minus(entry.amount);
      }
    }

    if (balance.lessThan(paymentAmount)) {
      throw new Error("Saldo insuficiente para pagar esta fatura.");
    }

    // Atualizar somente se a fatura continuar fechada
    const updatedInvoice = await tx.invoice.updateMany({
      where: {
        id: invoice.id,
        status: "CLOSED"
      },
      data: {
        status: "PAID",
        paidAt: new Date()
      }
    });

    if (updatedInvoice.count === 0) {
      throw new Error("Esta fatura já foi processada.");
    }

    // Marcar parcelas pendentes como pagas
    await tx.cardInstallment.updateMany({
      where: {
        invoiceId: invoice.id,
        status: "PENDING"
      },
      data: {
        status: "PAID",
        paidAt: new Date()
      }
    });

    // Registrar débito no livro-razão
    await tx.ledgerEntry.create({
      data: {
        type: "DEBIT",
        amount: paymentAmount,
        description: `Pagamento da fatura ${invoice.card.name} - ${String(invoice.referenceMonth).padStart(2, "0")}/${invoice.referenceYear}`,
        userId,
        accountId: account.id
      }
    });

    // Retornar fatura atualizada
    return tx.invoice.findUnique({
      where: {
        id: invoice.id
      },
      include: {
        card: true,
        installments: true
      }
    });
  });
}

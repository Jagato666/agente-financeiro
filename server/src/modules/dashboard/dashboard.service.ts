import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

export async function getDashboardSummary(userId: string) {
  const accounts = await prisma.account.findMany({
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
  });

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

  return {
    availableBalance: availableBalance.toFixed(2),
    activeAccountsCount: activeAccounts.length,
    accounts: activeAccounts
  };
}

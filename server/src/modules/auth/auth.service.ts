
import fs from "node:fs";
import path from "node:path";
import bcrypt from "../../../node_modules/bcryptjs/umd/index.js";

import { prisma } from "../../config/database.js";
import { ensureDefaultCategories } from "../categories/categories.service.js";

const RECEIPTS_DIR = path.resolve(process.cwd(), "uploads", "receipts");

// Cadastrar um novo usuário
export async function registerUser(data: {
  name: string;
  email: string;
  password: string;
}) {
  // Verifica se o e-mail já está cadastrado
  const existingUser = await prisma.user.findUnique({
    where: {
      email: data.email
    }
  });

  if (existingUser) {
    throw new Error("Este e-mail já está cadastrado.");
  }

  // Criptografa a senha antes de salvar
  const passwordHash = await bcrypt.hash(data.password, 12);

  // Salva o usuário no banco
  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      passwordHash
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true
    }
  });

  // Cria as categorias padrão para o novo usuário
  await ensureDefaultCategories(user.id);

  return user;
}

// Autenticar um usuário
export async function loginUser(data: {
  email: string;
  password: string;
}) {
  // Procura o usuário pelo e-mail
  const user = await prisma.user.findUnique({
    where: {
      email: data.email
    }
  });

  // Verifica se o usuário existe
  if (!user) {
    return null;
  }

  // Compara a senha informada com a senha criptografada
  const passwordIsValid = await bcrypt.compare(
    data.password,
    user.passwordHash
  );

  if (!passwordIsValid) {
    return null;
  }

  // Retorna os dados públicos do usuário
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt
  };
}

// Excluir permanentemente a conta do usuário e TODOS os dados vinculados
export async function deleteUserAccount(userId: string) {
  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true }
  });

  if (!existingUser) {
    return false;
  }

  const transactionsWithReceipts = await prisma.transaction.findMany({
    where: {
      userId,
      receiptPath: { not: null }
    },
    select: {
      receiptPath: true
    }
  });

  await prisma.$transaction(async (tx) => {
    await tx.ledgerEntry.updateMany({
      where: {
        userId,
        reversesEntryId: { not: null }
      },
      data: {
        reversesEntryId: null
      }
    });

    await tx.ledgerEntry.deleteMany({ where: { userId } });

    await tx.cardInstallment.deleteMany({
      where: {
        OR: [
          { purchase: { card: { userId } } },
          { invoice: { card: { userId } } }
        ]
      }
    });
    await tx.cardPurchase.deleteMany({ where: { card: { userId } } });
    await tx.invoice.deleteMany({ where: { card: { userId } } });
    await tx.creditCard.deleteMany({ where: { userId } });

    await tx.investmentOperation.deleteMany({
      where: { asset: { userId } }
    });
    await tx.investmentAsset.deleteMany({ where: { userId } });

    await tx.transfer.deleteMany({ where: { userId } });
    await tx.transaction.deleteMany({ where: { userId } });
    await tx.recurringExpense.deleteMany({ where: { userId } });
    await tx.financialGoal.deleteMany({ where: { userId } });
    await tx.budget.deleteMany({ where: { userId } });
    await tx.category.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.auditLog.deleteMany({ where: { userId } });

    await tx.user.delete({ where: { id: userId } });
  });

  for (const item of transactionsWithReceipts) {
    if (!item.receiptPath) continue;
    const fullPath = path.join(RECEIPTS_DIR, path.basename(item.receiptPath));
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignora erro caso o arquivo físico não exista mais
      }
    }
  }

  return true;
}

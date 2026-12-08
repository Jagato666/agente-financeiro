
import { prisma } from "../../config/database.js";

// Categorias padrão criadas automaticamente para cada usuário
export const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: "INCOME" | "EXPENSE";
  color: string;
}> = [
  // Despesas
  { name: "Alimentação", type: "EXPENSE", color: "#f97316" },
  { name: "Assinaturas", type: "EXPENSE", color: "#6366f1" },
  { name: "Compras", type: "EXPENSE", color: "#f43f5e" },
  { name: "Contas e Serviços", type: "EXPENSE", color: "#06b6d4" },
  { name: "Educação", type: "EXPENSE", color: "#8b5cf6" },
  { name: "Impostos e Taxas", type: "EXPENSE", color: "#64748b" },
  { name: "Investimentos", type: "EXPENSE", color: "#3b82f6" },
  { name: "Lazer", type: "EXPENSE", color: "#a855f7" },
  { name: "Metas", type: "EXPENSE", color: "#a69cff" },
  { name: "Moradia", type: "EXPENSE", color: "#ef4444" },
  { name: "Outros", type: "EXPENSE", color: "#94a3b8" },
  { name: "Saúde", type: "EXPENSE", color: "#ec4899" },
  { name: "Supermercado", type: "EXPENSE", color: "#eab308" },
  { name: "Transporte", type: "EXPENSE", color: "#3b82f6" },

  // Receitas
  { name: "Bônus", type: "INCOME", color: "#84cc16" },
  { name: "Freelance", type: "INCOME", color: "#22c55e" },
  { name: "Investimentos / Rendimentos", type: "INCOME", color: "#14b8a6" },
  { name: "Metas", type: "INCOME", color: "#14b8a6" },
  { name: "Outras Receitas", type: "INCOME", color: "#4ade80" },
  { name: "Reembolso", type: "INCOME", color: "#38bdf8" },
  { name: "Salário", type: "INCOME", color: "#10b981" },
  { name: "Vendas", type: "INCOME", color: "#0ea5e9" }
];

// Garantir que o usuário possua as categorias padrão caso ainda não tenha nenhuma
export async function ensureDefaultCategories(userId: string) {
  const existingCount = await prisma.category.count({
    where: { userId }
  });

  if (existingCount > 0) {
    return;
  }

  await prisma.category.createMany({
    data: DEFAULT_CATEGORIES.map((category) => ({
      ...category,
      userId
    })),
    skipDuplicates: true
  });
}

// Listar categorias do usuário
export async function getCategories(userId: string) {
  await ensureDefaultCategories(userId);

  return prisma.category.findMany({
    where: {
      userId
    },
    orderBy: {
      name: "asc"
    }
  });
}

// Criar categoria
export async function createCategory(
  userId: string,
  data: {
    name: string;
    type: "INCOME" | "EXPENSE";
    color: string;
  }
) {
  return prisma.category.create({
    data: {
      name: data.name,
      type: data.type,
      color: data.color,
      userId
    }
  });
}

// Atualizar categoria
export async function updateCategory(
  userId: string,
  categoryId: string,
  data: {
    name?: string;
    color?: string;
  }
) {
  const result = await prisma.category.updateMany({
    where: {
      id: categoryId,
      userId
    },
    data
  });

  if (result.count === 0) {
    return null;
  }

  return prisma.category.findFirst({
    where: {
      id: categoryId,
      userId
    }
  });
}

// Desativar categoria
export async function deactivateCategory(
  userId: string,
  categoryId: string
) {
  // O modelo Category não possui isActive.
  // A desativação será implementada quando esse campo existir no banco.
  return false;
}

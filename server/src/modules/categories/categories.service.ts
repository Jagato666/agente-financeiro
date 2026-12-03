
import { prisma } from "../../config/database.js";

// Listar categorias do usuário
export async function getCategories(userId: string) {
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

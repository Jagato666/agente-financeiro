
import bcrypt from "../../../node_modules/bcryptjs/umd/index.js";

import { prisma } from "../../config/database.js";
import { ensureDefaultCategories } from "../categories/categories.service.js";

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

import { Request, Router } from "express";

import { registerSchema, loginSchema } from "./auth.schemas.js";
import { registerUser, loginUser, deleteUserAccount } from "./auth.service.js";
import { prisma } from "../../config/database.js";
import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

const router = Router();

export const MAX_SAVED_ACCOUNTS = 4;

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  createdAt: true
} as const;

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

function getNormalizedSavedIds(req: Request): string[] {
  const raw = Array.isArray(req.session.savedUserIds)
    ? req.session.savedUserIds
    : [];
  const unique: string[] = [];

  for (const id of raw) {
    if (typeof id === "string" && id.trim() && !unique.includes(id)) {
      unique.push(id);
    }
  }

  // Compatibilidade com sessões antigas que só tinham userId
  if (
    req.session.userId &&
    !unique.includes(req.session.userId) &&
    unique.length < MAX_SAVED_ACCOUNTS
  ) {
    unique.unshift(req.session.userId);
  }

  return unique.slice(0, MAX_SAVED_ACCOUNTS);
}

async function resolveSavedAccounts(req: Request) {
  const savedIds = getNormalizedSavedIds(req);

  if (savedIds.length === 0) {
    req.session.savedUserIds = [];
    return [];
  }

  const users = await prisma.user.findMany({
    where: {
      id: { in: savedIds }
    },
    select: PUBLIC_USER_SELECT
  });

  const userById = new Map(users.map((u) => [u.id, u]));
  const orderedUsers = savedIds
    .map((id) => userById.get(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const validIds = orderedUsers.map((u) => u.id);
  req.session.savedUserIds = validIds;

  return orderedUsers;
}

// Cadastro
router.post("/register", async (req, res) => {
  try {
    const existingSaved = await resolveSavedAccounts(req);

    if (existingSaved.length >= MAX_SAVED_ACCOUNTS) {
      return res.status(400).json({
        success: false,
        message: `Limite de ${MAX_SAVED_ACCOUNTS} logins salvos atingido. Remova um login salvo antes de criar outra conta.`
      });
    }

    const data = registerSchema.parse(req.body);
    const user = await registerUser(data);

    const savedIds = existingSaved.map((u) => u.id);
    if (!savedIds.includes(user.id)) {
      savedIds.push(user.id);
    }

    req.session.userId = user.id;
    req.session.savedUserIds = savedIds.slice(0, MAX_SAVED_ACCOUNTS);
    await saveSession(req);

    const savedAccounts = await resolveSavedAccounts(req);

    return res.status(201).json({
      success: true,
      message: "Conta criada com sucesso!",
      user,
      savedAccounts
    });
  } catch (error) {
    if (error instanceof Error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Erro ao criar conta."
    });
  }
});

// Login
router.post("/login", async (req, res) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await loginUser(data);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "E-mail ou senha incorretos."
      });
    }

    const existingSaved = await resolveSavedAccounts(req);
    const savedIds = existingSaved.map((u) => u.id);

    if (!savedIds.includes(user.id)) {
      if (savedIds.length >= MAX_SAVED_ACCOUNTS) {
        return res.status(400).json({
          success: false,
          message: `Limite de ${MAX_SAVED_ACCOUNTS} logins salvos atingido. Remova um login salvo na tela de logins para adicionar outra conta.`
        });
      }
      savedIds.push(user.id);
    }

    req.session.userId = user.id;
    req.session.savedUserIds = savedIds;
    await saveSession(req);

    const savedAccounts = await resolveSavedAccounts(req);

    return res.json({
      success: true,
      message: "Login realizado com sucesso!",
      user,
      savedAccounts
    });
  } catch (error) {
    if (error instanceof Error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Erro ao realizar login."
    });
  }
});

// Listar logins salvos nesta sessão (até 4)
router.get("/saved-accounts", async (req, res) => {
  try {
    const savedAccounts = await resolveSavedAccounts(req);

    return res.json({
      success: true,
      activeUserId: req.session.userId ?? null,
      maxAccounts: MAX_SAVED_ACCOUNTS,
      savedAccounts
    });
  } catch (error) {
    console.error("Erro ao listar logins salvos:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao carregar logins salvos."
    });
  }
});

// Alternar para outro login salvo sem precisar digitar senha novamente
router.post("/switch", async (req, res) => {
  try {
    const targetUserId =
      typeof req.body?.userId === "string" ? req.body.userId.trim() : "";

    if (!targetUserId) {
      return res.status(400).json({
        success: false,
        message: "Informe qual conta deseja acessar."
      });
    }

    const savedAccounts = await resolveSavedAccounts(req);
    const targetUser = savedAccounts.find((u) => u.id === targetUserId);

    if (!targetUser) {
      return res.status(403).json({
        success: false,
        message:
          "Esta conta não está salva neste dispositivo. Faça login com e-mail e senha."
      });
    }

    req.session.userId = targetUser.id;
    await saveSession(req);

    return res.json({
      success: true,
      message: "Conta alternada com sucesso!",
      user: targetUser,
      savedAccounts
    });
  } catch (error) {
    console.error("Erro ao alternar conta:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao alternar conta."
    });
  }
});

// Remover um login salvo da tela de logins
router.delete("/saved-accounts/:userId", async (req, res) => {
  try {
    const targetUserId =
      typeof req.params.userId === "string" ? req.params.userId.trim() : "";

    if (!targetUserId) {
      return res.status(400).json({
        success: false,
        message: "ID de usuário inválido."
      });
    }

    const savedIds = getNormalizedSavedIds(req).filter(
      (id) => id !== targetUserId
    );
    req.session.savedUserIds = savedIds;

    if (req.session.userId === targetUserId) {
      req.session.userId = undefined;
    }

    await saveSession(req);
    const savedAccounts = await resolveSavedAccounts(req);

    return res.json({
      success: true,
      message: "Login removido com sucesso!",
      savedAccounts
    });
  } catch (error) {
    console.error("Erro ao remover login salvo:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao remover login salvo."
    });
  }
});

// Verificar usuário conectado
router.get("/me", async (req, res) => {
  try {
    const prevSavedLength = Array.isArray(req.session.savedUserIds)
      ? req.session.savedUserIds.length
      : -1;
    const savedAccounts = await resolveSavedAccounts(req);
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Usuário não autenticado.",
        savedAccounts
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER_SELECT
    });

    if (!user) {
      req.session.userId = undefined;
      req.session.savedUserIds = savedAccounts
        .filter((u) => u.id !== userId)
        .map((u) => u.id);
      await saveSession(req);

      return res.status(401).json({
        success: false,
        message: "Usuário não encontrado.",
        savedAccounts: savedAccounts.filter((u) => u.id !== userId)
      });
    }

    // Se a sessão antiga não tinha savedUserIds populado, persiste agora
    if (prevSavedLength !== savedAccounts.length) {
      await saveSession(req);
    }

    return res.json({ success: true, user, savedAccounts });
  } catch (error) {
    console.error("Erro ao buscar usuário:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao consultar usuário."
    });
  }
});

// Dados da conta protegidos
router.get("/profile", requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: PUBLIC_USER_SELECT
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Usuário não encontrado."
      });
    }

    return res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error("Erro ao buscar perfil:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao consultar perfil."
    });
  }
});

// Logout (desloga o usuário ativo mantendo os logins salvos na tela de logins)
router.post("/logout", async (req, res) => {
  try {
    const savedAccounts = await resolveSavedAccounts(req);
    req.session.userId = undefined;
    await saveSession(req);

    return res.json({
      success: true,
      message: "Logout realizado com sucesso!",
      savedAccounts
    });
  } catch (error) {
    console.error("Erro ao encerrar sessão:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao encerrar sessão."
    });
  }
});

// Excluir conta de usuário permanentemente junto com todos os dados
router.delete("/account", requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.userId!;
    const deleted = await deleteUserAccount(userId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Usuário não encontrado."
      });
    }

    req.session.savedUserIds = getNormalizedSavedIds(req).filter(
      (id) => id !== userId
    );
    req.session.userId = undefined;
    await saveSession(req);

    const savedAccounts = await resolveSavedAccounts(req);

    return res.json({
      success: true,
      message: "Sua conta e todas as informações foram excluídas permanentemente.",
      savedAccounts
    });
  } catch (error) {
    console.error("Erro ao excluir conta do usuário:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao excluir conta do usuário."
    });
  }
});

export default router;

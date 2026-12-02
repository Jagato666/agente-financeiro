
import { Router } from "express";

import { registerSchema, loginSchema } from "./auth.schemas.js";
import { registerUser, loginUser } from "./auth.service.js";
import { prisma } from "../../config/database.js";
import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

const router = Router();

// Cadastro
router.post("/register", async (req, res) => {
  try {
    const data = registerSchema.parse(req.body);
    const user = await registerUser(data);

    req.session.userId = user.id;

    return res.status(201).json({
      success: true,
      message: "Conta criada com sucesso!",
      user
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

    req.session.userId = user.id;

    return res.json({
      success: true,
      message: "Login realizado com sucesso!",
      user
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

// Verificar usuário conectado
router.get("/me", async (req, res) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Usuário não autenticado."
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Usuário não encontrado."
      });
    }

    return res.json({ success: true, user });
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
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true
      }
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

// Logout
router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        success: false,
        message: "Erro ao encerrar sessão."
      });
    }

    res.clearCookie("connect.sid");

    return res.json({
      success: true,
      message: "Logout realizado com sucesso!"
    });
  });
});

export default router;

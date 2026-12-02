
import { Router } from "express";

import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

import {
  createAccountSchema,
  updateAccountSchema
} from "./accounts.schemas.js";

import {
  getAccounts,
  createAccount,
  updateAccount,
  deactivateAccount
} from "./accounts.service.js";

const router = Router();

// Todas as rotas exigem autenticação
router.use(requireAuth);

// Listar contas
router.get("/", async (req: AuthRequest, res) => {
  try {
    const accounts = await getAccounts(req.userId!);

    return res.json({
      success: true,
      accounts
    });
  } catch (error) {
    console.error("Erro ao listar contas:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar contas."
    });
  }
});

// Criar conta
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createAccountSchema.parse(req.body);

    const account = await createAccount(req.userId!, data);

    return res.status(201).json({
      success: true,
      message: "Conta criada com sucesso!",
      account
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

// Atualizar conta
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const data = updateAccountSchema.parse(req.body);
    const accountId = req.params.id;

    if (typeof accountId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da conta inválido."
      });
    }

    const account = await updateAccount(
      req.userId!,
      accountId,
      data
    );

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Conta não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Conta atualizada com sucesso!",
      account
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
      message: "Erro ao atualizar conta."
    });
  }
});

// Desativar conta
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const accountId = req.params.id;

    if (typeof accountId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da conta inválido."
      });
    }

    const deactivated = await deactivateAccount(
      req.userId!,
      accountId
    );

    if (!deactivated) {
      return res.status(404).json({
        success: false,
        message: "Conta não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Conta desativada com sucesso."
    });
  } catch (error) {
    console.error("Erro ao desativar conta:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao desativar conta."
    });
  }
});

export default router;

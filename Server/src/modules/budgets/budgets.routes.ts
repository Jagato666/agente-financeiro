
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import {
  createBudgetSchema,
  updateBudgetSchema
} from "./budgets.schemas.js";

import {
  getBudgets,
  createBudget,
  updateBudget,
  deleteBudget
} from "./budgets.service.js";

const router = Router();

router.use(requireAuth);

// Listar orçamentos
router.get("/", async (req: AuthRequest, res) => {
  try {
    const budgets = await getBudgets(req.userId!);

    return res.json({
      success: true,
      budgets
    });
  } catch (error) {
    console.error("Erro ao listar orçamentos:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar orçamentos."
    });
  }
});

// Criar orçamento
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createBudgetSchema.parse(req.body);

    const budget = await createBudget(
      req.userId!,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Orçamento criado com sucesso!",
      budget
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
      message: "Erro ao criar orçamento."
    });
  }
});

// Atualizar orçamento
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const budgetId = req.params.id;

    if (typeof budgetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do orçamento inválido."
      });
    }

    const data = updateBudgetSchema.parse(req.body);

    const budget = await updateBudget(
      req.userId!,
      budgetId,
      data
    );

    if (!budget) {
      return res.status(404).json({
        success: false,
        message: "Orçamento não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Orçamento atualizado com sucesso!",
      budget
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
      message: "Erro ao atualizar orçamento."
    });
  }
});

// Excluir orçamento
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const budgetId = req.params.id;

    if (typeof budgetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do orçamento inválido."
      });
    }

    const deleted = await deleteBudget(
      req.userId!,
      budgetId
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Orçamento não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Orçamento excluído com sucesso."
    });
  } catch (error) {
    console.error("Erro ao excluir orçamento:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao excluir orçamento."
    });
  }
});

export default router;

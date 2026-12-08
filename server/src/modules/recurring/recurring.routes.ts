import { Router } from "express";
import { requireAuth, AuthRequest } from "../../middlewares/auth.js";
import { createRecurringExpenseSchema } from "./recurring.schemas.js";
import {
  getRecurringExpenses,
  createRecurringExpense,
  deleteRecurringExpense
} from "./recurring.service.js";

const router = Router();

router.use(requireAuth);

// Listar despesas recorrentes
router.get("/", async (req: AuthRequest, res) => {
  try {
    const recurringExpenses = await getRecurringExpenses(req.userId!);

    return res.json({
      success: true,
      recurringExpenses
    });
  } catch (error) {
    console.error("Erro ao listar despesas recorrentes:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar despesas recorrentes."
    });
  }
});

// Cadastrar despesa recorrente
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createRecurringExpenseSchema.parse(req.body);

    const recurringExpense = await createRecurringExpense(req.userId!, data);

    return res.status(201).json({
      success: true,
      message: "Despesa recorrente cadastrada com sucesso!",
      recurringExpense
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
      message: "Erro ao cadastrar despesa recorrente."
    });
  }
});

// Excluir despesa recorrente
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const recurringId = req.params.id;

    if (typeof recurringId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const deleted = await deleteRecurringExpense(req.userId!, recurringId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Despesa recorrente não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Despesa recorrente excluída com sucesso!"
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
      message: "Erro ao excluir despesa recorrente."
    });
  }
});

export default router;

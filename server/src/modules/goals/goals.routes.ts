
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import {
  createGoalSchema,
  updateGoalSchema,
  goalMovementSchema
} from "./goals.schemas.js";

import {
  getGoals,
  getGoal,
  createGoal,
  updateGoal,
  deleteGoal,
  contributeToGoal,
  withdrawFromGoal
} from "./goals.service.js";

const router = Router();

router.use(requireAuth);

// Listar metas
router.get("/", async (req: AuthRequest, res) => {
  try {
    const goals = await getGoals(req.userId!);

    return res.json({
      success: true,
      goals
    });
  } catch (error) {
    console.error("Erro ao listar metas:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar metas."
    });
  }
});

// Consultar uma meta
router.get("/:id", async (req: AuthRequest, res) => {
  try {
    const goalId = req.params.id;

    if (typeof goalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da meta inválido."
      });
    }

    const goal = await getGoal(req.userId!, goalId);

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: "Meta não encontrada."
      });
    }

    return res.json({
      success: true,
      goal
    });
  } catch (error) {
    console.error("Erro ao consultar meta:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao consultar meta."
    });
  }
});

// Criar meta
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createGoalSchema.parse(req.body);

    const goal = await createGoal(req.userId!, data);

    return res.status(201).json({
      success: true,
      message: "Meta criada com sucesso!",
      goal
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
      message: "Erro ao criar meta."
    });
  }
});

// Atualizar meta
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const goalId = req.params.id;

    if (typeof goalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da meta inválido."
      });
    }

    const data = updateGoalSchema.parse(req.body);

    const goal = await updateGoal(
      req.userId!,
      goalId,
      data
    );

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: "Meta não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Meta atualizada com sucesso!",
      goal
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
      message: "Erro ao atualizar meta."
    });
  }
});

// Aportar valor de uma conta na meta
router.post("/:id/contribute", async (req: AuthRequest, res) => {
  try {
    const goalId = req.params.id;

    if (typeof goalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da meta inválido."
      });
    }

    const data = goalMovementSchema.parse(req.body);
    const result = await contributeToGoal(req.userId!, goalId, data);

    return res.status(201).json({
      success: true,
      message: "Valor adicionado à meta com sucesso!",
      goal: result.goal,
      transaction: result.transaction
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
      message: "Erro ao adicionar valor na meta."
    });
  }
});

// Resgatar valor da meta para uma conta
router.post("/:id/withdraw", async (req: AuthRequest, res) => {
  try {
    const goalId = req.params.id;

    if (typeof goalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da meta inválido."
      });
    }

    const data = goalMovementSchema.parse(req.body);
    const result = await withdrawFromGoal(req.userId!, goalId, data);

    return res.status(201).json({
      success: true,
      message: "Valor retornado para a conta com sucesso!",
      goal: result.goal,
      transaction: result.transaction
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
      message: "Erro ao retornar valor da meta."
    });
  }
});

// Excluir meta
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const goalId = req.params.id;

    if (typeof goalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da meta inválido."
      });
    }

    const deleted = await deleteGoal(
      req.userId!,
      goalId
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Meta não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Meta excluída com sucesso."
    });
  } catch (error) {
    console.error("Erro ao excluir meta:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao excluir meta."
    });
  }
});

export default router;

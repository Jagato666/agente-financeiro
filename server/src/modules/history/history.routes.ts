
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import { historyQuerySchema } from "./history.schemas.js";

import {
  getHistory,
  getEntityHistory
} from "./history.service.js";

const router = Router();

router.use(requireAuth);

// Consultar histórico geral
router.get("/", async (req: AuthRequest, res) => {
  try {
    const filters = historyQuerySchema.parse(req.query);

    const result = await getHistory(
      req.userId!,
      filters
    );

    return res.json({
      success: true,
      ...result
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
      message: "Erro ao consultar histórico."
    });
  }
});

// Consultar histórico de um registro
router.get(
  "/:entityType/:entityId",
  async (req: AuthRequest, res) => {
    try {
      const { entityType, entityId } = req.params;

      if (
        typeof entityType !== "string" ||
        typeof entityId !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Identificação inválida."
        });
      }

      const history = await getEntityHistory(
        req.userId!,
        entityType,
        entityId
      );

      return res.json({
        success: true,
        history
      });
    } catch (error) {
      console.error("Erro ao consultar histórico:", error);

      return res.status(500).json({
        success: false,
        message: "Erro ao consultar histórico."
      });
    }
  }
);

export default router;

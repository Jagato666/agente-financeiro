
import { Router } from "express";

import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

import { createTransferSchema } from "./transfers.schemas.js";

import {
  createTransfer,
  getTransfers
} from "./transfers.service.js";

const router = Router();

// Todas as rotas exigem autenticação
router.use(requireAuth);

// Listar transferências
router.get("/", async (req: AuthRequest, res) => {
  try {
    const transfers = await getTransfers(req.userId!);

    return res.json({
      success: true,
      transfers
    });
  } catch (error) {
    console.error("Erro ao listar transferências:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar transferências."
    });
  }
});

// Criar transferência
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createTransferSchema.parse(req.body);

    const transfer = await createTransfer(
      req.userId!,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Transferência realizada com sucesso!",
      transfer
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
      message: "Erro ao realizar transferência."
    });
  }
});

export default router;

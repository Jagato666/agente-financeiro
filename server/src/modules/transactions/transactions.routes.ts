
import { Router } from "express";

import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

import {
  createTransactionSchema,
  updateTransactionSchema,
  payTransactionSchema
} from "./transactions.schemas.js";

import {
  getTransactions,
  createTransaction,
  updateTransaction,
  payTransaction,
  cancelTransaction,
  deleteTransaction
} from "./transactions.service.js";

const router = Router();

// Todas as rotas exigem autenticação
router.use(requireAuth);

// Listar movimentações
router.get("/", async (req: AuthRequest, res) => {
  try {
    const transactions = await getTransactions(req.userId!);

    return res.json({
      success: true,
      transactions
    });
  } catch (error) {
    console.error("Erro ao listar movimentações:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar movimentações."
    });
  }
});

// Criar movimentação
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createTransactionSchema.parse(req.body);

    const transaction = await createTransaction(
      req.userId!,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Movimentação criada com sucesso!",
      transaction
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
      message: "Erro ao criar movimentação."
    });
  }
});

// Atualizar movimentação
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const transactionId = req.params.id;

    if (typeof transactionId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da movimentação inválido."
      });
    }

    const data = updateTransactionSchema.parse(req.body);

    const transaction = await updateTransaction(
      req.userId!,
      transactionId,
      data
    );

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Movimentação não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Movimentação atualizada com sucesso!",
      transaction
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
      message: "Erro ao atualizar movimentação."
    });
  }
});

// Confirmar pagamento
router.post("/:id/pay", async (req: AuthRequest, res) => {
  try {
    const transactionId = req.params.id;

    if (typeof transactionId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da movimentação inválido."
      });
    }

    const parsedBody = payTransactionSchema.parse(req.body ?? {});

    const transaction = await payTransaction(
      req.userId!,
      transactionId,
      parsedBody.paidAt
    );

    return res.json({
      success: true,
      message: "Movimentação paga com sucesso!",
      transaction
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
      message: "Erro ao confirmar pagamento."
    });
  }
});

// Cancelar movimentação
router.post("/:id/cancel", async (req: AuthRequest, res) => {
  try {
    const transactionId = req.params.id;

    if (typeof transactionId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da movimentação inválido."
      });
    }

    const transaction = await cancelTransaction(
      req.userId!,
      transactionId
    );

    return res.json({
      success: true,
      message: "Movimentação cancelada com sucesso!",
      transaction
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
      message: "Erro ao cancelar movimentação."
    });
  }
});

// Excluir movimentação
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const transactionId = req.params.id;

    if (typeof transactionId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da movimentação inválido."
      });
    }

    const deleted = await deleteTransaction(
      req.userId!,
      transactionId
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Movimentação não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Movimentação excluída com sucesso!"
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
      message: "Erro ao excluir movimentação."
    });
  }
});

export default router;

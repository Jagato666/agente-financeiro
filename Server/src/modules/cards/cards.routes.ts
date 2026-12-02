
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import {
  createCreditCardSchema,
  updateCreditCardSchema,
  createCardPurchaseSchema
} from "./cards.schemas.js";

import {
  getCards,
  createCard,
  updateCard,
  deactivateCard,
  createCardPurchase,
  getCardPurchases
} from "./cards.service.js";

const router = Router();

router.use(requireAuth);

// Listar cartões
router.get("/", async (req: AuthRequest, res) => {
  try {
    const cards = await getCards(req.userId!);

    return res.json({ success: true, cards });
  } catch (error) {
    console.error("Erro ao listar cartões:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar cartões."
    });
  }
});

// Cadastrar cartão
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createCreditCardSchema.parse(req.body);
    const card = await createCard(req.userId!, data);

    return res.status(201).json({
      success: true,
      message: "Cartão cadastrado com sucesso!",
      card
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
      message: "Erro ao cadastrar cartão."
    });
  }
});

// Listar compras de um cartão
router.get("/:id/purchases", async (req: AuthRequest, res) => {
  try {
    const cardId = req.params.id;

    if (typeof cardId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do cartão inválido."
      });
    }

    const purchases = await getCardPurchases(
      req.userId!,
      cardId
    );

    return res.json({
      success: true,
      purchases
    });
  } catch (error) {
    if (error instanceof Error) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar compras."
    });
  }
});

// Registrar compra no cartão
router.post("/:id/purchases", async (req: AuthRequest, res) => {
  try {
    const cardId = req.params.id;

    if (typeof cardId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do cartão inválido."
      });
    }

    const data = createCardPurchaseSchema.parse(req.body);

    const purchase = await createCardPurchase(
      req.userId!,
      cardId,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Compra registrada com sucesso!",
      purchase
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
      message: "Erro ao registrar compra."
    });
  }
});

// Atualizar cartão
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const cardId = req.params.id;

    if (typeof cardId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do cartão inválido."
      });
    }

    const data = updateCreditCardSchema.parse(req.body);

    const card = await updateCard(
      req.userId!,
      cardId,
      data
    );

    if (!card) {
      return res.status(404).json({
        success: false,
        message: "Cartão não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Cartão atualizado com sucesso!",
      card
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
      message: "Erro ao atualizar cartão."
    });
  }
});

// Desativar cartão
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const cardId = req.params.id;

    if (typeof cardId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID do cartão inválido."
      });
    }

    const deactivated = await deactivateCard(
      req.userId!,
      cardId
    );

    if (!deactivated) {
      return res.status(404).json({
        success: false,
        message: "Cartão não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Cartão desativado com sucesso."
    });
  } catch (error) {
    console.error("Erro ao desativar cartão:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao desativar cartão."
    });
  }
});

export default router;

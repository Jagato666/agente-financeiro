
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import { payInvoiceSchema } from "./invoices.schemas.js";

import {
  getInvoices,
  getInvoice,
  closeInvoice,
  payInvoice
} from "./invoices.service.js";

const router = Router();

router.use(requireAuth);

// Listar faturas
router.get("/", async (req: AuthRequest, res) => {
  try {
    const invoices = await getInvoices(req.userId!);

    return res.json({
      success: true,
      invoices
    });
  } catch (error) {
    console.error("Erro ao listar faturas:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar faturas."
    });
  }
});

// Consultar uma fatura
router.get("/:id", async (req: AuthRequest, res) => {
  try {
    const invoiceId = req.params.id;

    if (typeof invoiceId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da fatura inválido."
      });
    }

    const invoice = await getInvoice(
      req.userId!,
      invoiceId
    );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Fatura não encontrada."
      });
    }

    return res.json({
      success: true,
      invoice
    });
  } catch (error) {
    console.error("Erro ao consultar fatura:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao consultar fatura."
    });
  }
});

// Fechar fatura
router.post("/:id/close", async (req: AuthRequest, res) => {
  try {
    const invoiceId = req.params.id;

    if (typeof invoiceId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da fatura inválido."
      });
    }

    const invoice = await closeInvoice(
      req.userId!,
      invoiceId
    );

    return res.json({
      success: true,
      message: "Fatura fechada com sucesso!",
      invoice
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
      message: "Erro ao fechar fatura."
    });
  }
});

// Pagar fatura
router.post("/:id/pay", async (req: AuthRequest, res) => {
  try {
    const invoiceId = req.params.id;

    if (typeof invoiceId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da fatura inválido."
      });
    }

    const data = payInvoiceSchema.parse(req.body);

    const invoice = await payInvoice(
      req.userId!,
      invoiceId,
      data.accountId
    );

    return res.json({
      success: true,
      message: "Fatura paga com sucesso!",
      invoice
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
      message: "Erro ao pagar fatura."
    });
  }
});

export default router;

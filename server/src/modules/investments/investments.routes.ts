
import { Router } from "express";

import {
  requireAuth,
  AuthRequest
} from "../../middlewares/auth.js";

import {
  createAssetSchema,
  updateAssetSchema,
  createOperationSchema,
  simpleInvestmentMovementSchema,
  recordYieldSchema
} from "./investments.schemas.js";

import {
  getInvestmentsOverview,
  getAsset,
  createAsset,
  updateAsset,
  deactivateAsset,
  getAssetOperations,
  createOperation,
  investInAsset,
  recordAssetYield,
  resetAssetYield,
  redeemFromAsset
} from "./investments.service.js";

const router = Router();

router.use(requireAuth);

// Listar ativos + resumo consolidado
router.get("/", async (req: AuthRequest, res) => {
  try {
    const overview = await getInvestmentsOverview(req.userId!);

    return res.json({
      success: true,
      assets: overview.assets,
      summary: overview.summary
    });
  } catch (error) {
    console.error("Erro ao listar investimentos:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar investimentos."
    });
  }
});

// Criar ativo
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createAssetSchema.parse(req.body);

    const asset = await createAsset(req.userId!, data);

    return res.status(201).json({
      success: true,
      message: "Ativo cadastrado com sucesso!",
      asset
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
      message: "Erro ao cadastrar ativo."
    });
  }
});

// Consultar ativo
router.get("/:id", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const asset = await getAsset(req.userId!, assetId);

    if (!asset) {
      return res.status(404).json({
        success: false,
        message: "Ativo não encontrado."
      });
    }

    return res.json({
      success: true,
      asset
    });
  } catch (error) {
    console.error("Erro ao consultar ativo:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao consultar ativo."
    });
  }
});

// Atualizar ativo
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const data = updateAssetSchema.parse(req.body);

    const asset = await updateAsset(
      req.userId!,
      assetId,
      data
    );

    if (!asset) {
      return res.status(404).json({
        success: false,
        message: "Ativo não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Ativo atualizado com sucesso!",
      asset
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
      message: "Erro ao atualizar ativo."
    });
  }
});

// Desativar ativo
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const deleted = await deactivateAsset(
      req.userId!,
      assetId
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Ativo não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Ativo desativado com sucesso."
    });
  } catch (error) {
    console.error("Erro ao desativar ativo:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao desativar ativo."
    });
  }
});

// Listar operações de um ativo
router.get("/:id/operations", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const operations = await getAssetOperations(
      req.userId!,
      assetId
    );

    if (!operations) {
      return res.status(404).json({
        success: false,
        message: "Ativo não encontrado."
      });
    }

    return res.json({
      success: true,
      operations
    });
  } catch (error) {
    console.error("Erro ao listar operações:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar operações."
    });
  }
});

// Registrar operação
router.post("/:id/operations", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const data = createOperationSchema.parse(req.body);

    const operation = await createOperation(
      req.userId!,
      assetId,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Operação registrada com sucesso!",
      operation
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
      message: "Erro ao registrar operação."
    });
  }
});

// Aportar valor em um investimento (livre ou retirando de uma conta)
router.post("/:id/invest", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const data = simpleInvestmentMovementSchema.parse(req.body);
    const operation = await investInAsset(req.userId!, assetId, data);

    return res.status(201).json({
      success: true,
      message: "Valor investido com sucesso!",
      operation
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
      message: "Erro ao investir no ativo."
    });
  }
});

// Registrar rendimento no investimento
router.post("/:id/yield", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const data = recordYieldSchema.parse(req.body);
    const operation = await recordAssetYield(req.userId!, assetId, data);

    return res.status(201).json({
      success: true,
      message: "Rendimento registrado com sucesso!",
      operation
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
      message: "Erro ao registrar rendimento."
    });
  }
});

// Resetar rendimento do investimento
router.delete("/:id/yield", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const result = await resetAssetYield(req.userId!, assetId);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Investimento não encontrado."
      });
    }

    return res.json({
      success: true,
      message: "Rendimento resetado com sucesso!",
      removedOperations: result.removedOperations
    });
  } catch (error) {
    console.error("Erro ao resetar rendimento:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao resetar rendimento."
    });
  }
});

// Resgatar valor investido (livre ou retornando para uma conta)
router.post("/:id/redeem", async (req: AuthRequest, res) => {
  try {
    const assetId = req.params.id;

    if (typeof assetId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID inválido."
      });
    }

    const data = simpleInvestmentMovementSchema.parse(req.body);
    const operation = await redeemFromAsset(req.userId!, assetId, data);

    return res.status(201).json({
      success: true,
      message: "Resgate registrado com sucesso!",
      operation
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
      message: "Erro ao resgatar investimento."
    });
  }
});

export default router;

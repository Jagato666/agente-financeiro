
import { Router } from "express";

import { requireAuth, AuthRequest } from "../../middlewares/auth.js";

import {
  createCategorySchema,
  updateCategorySchema
} from "./categories.schemas.js";

import {
  getCategories,
  createCategory,
  updateCategory,
  deactivateCategory
} from "./categories.service.js";

const router = Router();

// Todas as rotas exigem autenticação
router.use(requireAuth);

// Listar categorias
router.get("/", async (req: AuthRequest, res) => {
  try {
    const categories = await getCategories(req.userId!);

    return res.json({
      success: true,
      categories
    });
  } catch (error) {
    console.error("Erro ao listar categorias:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao buscar categorias."
    });
  }
});

// Criar categoria
router.post("/", async (req: AuthRequest, res) => {
  try {
    const data = createCategorySchema.parse(req.body);

    const category = await createCategory(
      req.userId!,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Categoria criada com sucesso!",
      category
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
      message: "Erro ao criar categoria."
    });
  }
});

// Atualizar categoria
router.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const categoryId = req.params.id;

    if (typeof categoryId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da categoria inválido."
      });
    }

    const data = updateCategorySchema.parse(req.body);

    const category = await updateCategory(
      req.userId!,
      categoryId,
      data
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Categoria não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Categoria atualizada com sucesso!",
      category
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
      message: "Erro ao atualizar categoria."
    });
  }
});

// Desativar categoria
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const categoryId = req.params.id;

    if (typeof categoryId !== "string") {
      return res.status(400).json({
        success: false,
        message: "ID da categoria inválido."
      });
    }

    const deactivated = await deactivateCategory(
      req.userId!,
      categoryId
    );

    if (!deactivated) {
      return res.status(404).json({
        success: false,
        message: "Categoria não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Categoria desativada com sucesso."
    });
  } catch (error) {
    console.error("Erro ao desativar categoria:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao desativar categoria."
    });
  }
});

export default router;

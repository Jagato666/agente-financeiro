import { Router } from "express";
import { requireAuth, AuthRequest } from "../../middlewares/auth.js";
import { getDashboardSummary } from "./dashboard.service.js";

const router = Router();

router.use(requireAuth);

// Resumo completo do Dashboard
router.get("/", async (req: AuthRequest, res) => {
  try {
    const dashboard = await getDashboardSummary(req.userId!);

    return res.json({
      success: true,
      dashboard
    });
  } catch (error) {
    console.error("Erro ao carregar dashboard:", error);

    return res.status(500).json({
      success: false,
      message: "Erro ao carregar os dados do dashboard."
    });
  }
});

export default router;

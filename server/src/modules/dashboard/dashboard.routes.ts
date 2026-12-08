import { Router } from "express";
import { requireAuth, AuthRequest } from "../../middlewares/auth.js";
import { getDashboardSummary } from "./dashboard.service.js";

const router = Router();

router.use(requireAuth);

// Resumo completo do Dashboard
router.get("/", async (req: AuthRequest, res) => {
  try {
    const rawMonths = Number(req.query.months);
    const periodMonths: 6 | 12 | 36 =
      rawMonths === 12 ? 12 : rawMonths === 36 ? 36 : 6;

    const dashboard = await getDashboardSummary(
      req.userId!,
      new Date(),
      periodMonths
    );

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

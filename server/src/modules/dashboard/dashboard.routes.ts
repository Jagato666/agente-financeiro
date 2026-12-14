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

    const rawYear = Number(req.query.year);
    const rawMonth = Number(req.query.month);
    const rawDay = Number(req.query.day);

    const hasValidClientDate =
      Number.isInteger(rawYear) &&
      rawYear >= 2000 &&
      rawYear <= 2100 &&
      Number.isInteger(rawMonth) &&
      rawMonth >= 1 &&
      rawMonth <= 12;

    const safeDay =
      Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 31 ? rawDay : 15;

    const referenceDate = hasValidClientDate
      ? new Date(Date.UTC(rawYear, rawMonth - 1, safeDay, 12, 0, 0))
      : new Date();

    const dashboard = await getDashboardSummary(
      req.userId!,
      referenceDate,
      periodMonths
    );

    res.setHeader("Cache-Control", "no-store");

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

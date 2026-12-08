import express from "express";
import cors from "cors";
import helmet from "helmet";

import { errorHandler } from "./middlewares/errorHandler.js";
import { prisma } from "./config/database.js";
import { env } from "./config/env.js";
import { sessionMiddleware } from "./config/session.js";

import authRoutes from "./modules/auth/auth.routes.js";
import accountRoutes from "./modules/accounts/accounts.routes.js";
import transactionRoutes from "./modules/transactions/transactions.routes.js";
import categoryRoutes from "./modules/categories/categories.routes.js";
import transferRoutes from "./modules/transfers/transfers.routes.js";
import cardRoutes from "./modules/cards/cards.routes.js";
import invoiceRoutes from "./modules/cards/invoices.routes.js";
import budgetRoutes from "./modules/budgets/budgets.routes.js";
import goalRoutes from "./modules/goals/goals.routes.js";
import investmentRoutes from "./modules/investments/investments.routes.js";
import historyRoutes from "./modules/history/history.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import recurringRoutes from "./modules/recurring/recurring.routes.js";

const app = express();

// Necessário atrás de proxy HTTPS (Render, Railway, etc.) para cookies Secure
app.set("trust proxy", 1);

// Segurança básica (permite abrir comprovantes/anexos cross-origin pelo frontend)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);

// Comunicação com o frontend (localhost + GitHub Pages / origens configuradas)
const allowedOrigins = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origem não permitida pelo CORS: ${origin}`));
    },
    credentials: true
  })
);

// Permite receber JSON (inclui envio de comprovantes em base64)
app.use(express.json({ limit: "8mb" }));

// Configuração das sessões
app.use(sessionMiddleware);

// Rotas de autenticação
app.use("/api/auth", authRoutes);

// Rotas de contas bancárias
app.use("/api/accounts", accountRoutes);

// Rotas de movimentações
app.use("/api/transactions", transactionRoutes);

// Rotas de categorias
app.use("/api/categories", categoryRoutes);

// Rotas de transferências
app.use("/api/transfers", transferRoutes);

// Rotas de cartões
app.use("/api/cards", cardRoutes);

// Rotas de faturas
app.use("/api/invoices", invoiceRoutes);

// Rotas de orçamentos
app.use("/api/budgets", budgetRoutes);

// Rotas de metas financeiras
app.use("/api/goals", goalRoutes);

// Rotas de investimentos
app.use("/api/investments", investmentRoutes);

// Rotas de histórico
app.use("/api/history", historyRoutes);

// Rotas do dashboard
app.use("/api/dashboard", dashboardRoutes);

// Rotas de despesas recorrentes
app.use("/api/recurring-expenses", recurringRoutes);

// Teste da API e do banco de dados
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return res.json({
      success: true,
      message: "Agente Financeiro API funcionando!",
      database: "Conectado"
    });
  } catch (error) {
    console.error("Erro ao conectar ao banco:", error);

    return res.status(500).json({
      success: false,
      message: "API funcionando, mas houve um erro na conexão com o banco."
    });
  }
});

// Tratamento de erros
app.use(errorHandler);

export default app;

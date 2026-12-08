import { z } from "zod";

const investmentTypes = [
  "STOCK",
  "REIT",
  "FIXED_INCOME",
  "CRYPTO",
  "ETF",
  "FUND",
  "OTHER"
] as const;

const normalizedDateSchema = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00.000Z`
      : value,
  z.coerce.date().optional().nullable()
);

// Cadastro de ativo (com aporte inicial opcional, livre ou retirando de uma conta)
export const createAssetSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome do investimento precisa ter pelo menos 2 caracteres.")
    .max(100, "O nome deve ter no máximo 100 caracteres."),

  ticker: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional(),

  type: z.enum(investmentTypes).default("FIXED_INCOME"),

  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional(),

  initialAmount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .min(0, "O valor inicial não pode ser negativo.")
    .max(999999999999.99)
    .default(0),

  accountId: z
    .string()
    .uuid("Conta inválida.")
    .nullable()
    .optional(),

  operatedAt: normalizedDateSchema
});

// Atualização de ativo
export const updateAssetSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),

  ticker: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional(),

  type: z.enum(investmentTypes).optional(),

  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

// Aporte ou resgate simplificado (valor livre ou vinculado a uma conta)
export const simpleInvestmentMovementSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto."),

  accountId: z
    .string()
    .uuid("Conta inválida.")
    .nullable()
    .optional(),

  operatedAt: normalizedDateSchema,

  description: z
    .string()
    .trim()
    .max(120, "A descrição deve ter no máximo 120 caracteres.")
    .nullable()
    .optional()
});

// Registro de rendimento (quanto o investimento rendeu)
export const recordYieldSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O rendimento precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto."),

  operatedAt: normalizedDateSchema,

  description: z
    .string()
    .trim()
    .max(120, "A descrição deve ter no máximo 120 caracteres.")
    .nullable()
    .optional()
});

// Cadastro de operação detalhada
export const createOperationSchema = z.object({
  type: z.enum(["BUY", "SELL", "DIVIDEND"]),

  quantity: z.coerce
    .number()
    .finite()
    .min(0)
    .default(0),

  unitPrice: z.coerce
    .number()
    .finite()
    .min(0)
    .default(0),

  totalAmount: z.coerce
    .number()
    .finite()
    .positive("O valor da operação precisa ser maior que zero.")
    .max(999999999999.99),

  fees: z.coerce
    .number()
    .finite()
    .min(0, "As taxas não podem ser negativas.")
    .max(999999999999.99)
    .default(0),

  operatedAt: z.coerce.date(),

  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
}).superRefine((data, ctx) => {
  if (data.type === "BUY" || data.type === "SELL") {
    if (data.quantity <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Informe uma quantidade maior que zero."
      });
    }

    if (data.unitPrice <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["unitPrice"],
        message: "Informe um preço unitário maior que zero."
      });
    }
  }

  if (data.type === "DIVIDEND" && data.quantity !== 0) {
    ctx.addIssue({
      code: "custom",
      path: ["quantity"],
      message: "Dividendos não precisam de quantidade."
    });
  }
});

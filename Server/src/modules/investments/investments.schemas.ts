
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

// Cadastro de ativo
export const createAssetSchema = z.object({
  name: z.string().trim().min(2).max(100),

  ticker: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional(),

  type: z.enum(investmentTypes),

  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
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

// Cadastro de operação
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

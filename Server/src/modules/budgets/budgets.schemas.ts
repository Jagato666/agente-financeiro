
import { z } from "zod";

// Cadastro de orçamento
export const createBudgetSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80, "O nome deve ter no máximo 80 caracteres.")
    .nullable()
    .optional(),

  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O orçamento precisa ser maior que zero.")
    .max(999999999999.99, "Valor muito alto."),

  referenceMonth: z.coerce
    .number()
    .int()
    .min(1)
    .max(12),

  referenceYear: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100),

  categoryId: z
    .string()
    .uuid("Categoria inválida.")
});

// Atualização de orçamento
export const updateBudgetSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80, "O nome deve ter no máximo 80 caracteres.")
    .nullable()
    .optional(),

  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O orçamento precisa ser maior que zero.")
    .max(999999999999.99, "Valor muito alto.")
    .optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

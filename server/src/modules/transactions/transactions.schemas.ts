
import { z } from "zod";

// Tipos de movimentação
const transactionTypes = ["INCOME", "EXPENSE"] as const;

// Situação da movimentação
const transactionStatuses = ["PENDING", "PAID"] as const;

// Validação para criar uma movimentação
export const createTransactionSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, "A descrição precisa ter pelo menos 2 caracteres.")
    .max(120, "A descrição deve ter no máximo 120 caracteres."),

  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto."),

  type: z.enum(transactionTypes),

  status: z.enum(transactionStatuses).default("PENDING"),

  accountId: z.string().uuid("Conta inválida."),

  categoryId: z
    .string()
    .uuid("Categoria inválida.")
    .optional()
    .nullable(),

  dueDate: z.coerce
    .date()
    .optional()
    .nullable()
});

// Validação para atualizar uma movimentação
export const updateTransactionSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, "A descrição precisa ter pelo menos 2 caracteres.")
    .max(120, "A descrição deve ter no máximo 120 caracteres.")
    .optional(),

  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto.")
    .optional(),

  type: z.enum(transactionTypes).optional(),

  status: z.enum(transactionStatuses).optional(),

  accountId: z
    .string()
    .uuid("Conta inválida.")
    .optional(),

  categoryId: z
    .string()
    .uuid("Categoria inválida.")
    .optional()
    .nullable(),

  dueDate: z.coerce
    .date()
    .optional()
    .nullable()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

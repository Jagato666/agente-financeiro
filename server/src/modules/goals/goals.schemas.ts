
import { z } from "zod";

// Cadastro de meta
export const createGoalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome precisa ter pelo menos 2 caracteres.")
    .max(100, "O nome deve ter no máximo 100 caracteres."),

  description: z
    .string()
    .trim()
    .max(500, "A descrição deve ter no máximo 500 caracteres.")
    .nullable()
    .optional(),

  targetAmount: z.coerce
    .number()
    .finite()
    .positive("O valor desejado precisa ser maior que zero.")
    .max(999999999999.99),

  currentAmount: z.coerce
    .number()
    .finite()
    .min(0, "O valor guardado não pode ser negativo.")
    .max(999999999999.99)
    .default(0),

  deadline: z.coerce.date().nullable().optional()
});

// Atualização de meta
export const updateGoalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .optional(),

  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional(),

  targetAmount: z.coerce
    .number()
    .finite()
    .positive()
    .max(999999999999.99)
    .optional(),

  currentAmount: z.coerce
    .number()
    .finite()
    .min(0)
    .max(999999999999.99)
    .optional(),

  deadline: z.coerce.date().nullable().optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

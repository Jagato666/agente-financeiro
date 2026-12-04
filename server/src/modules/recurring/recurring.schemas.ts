import { z } from "zod";

const recurrenceFrequencies = ["WEEKLY", "MONTHLY", "YEARLY"] as const;

const dueDateInputSchema = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00.000Z`
      : value,
  z.coerce.date()
);

export const createRecurringExpenseSchema = z.object({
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

  frequency: z.enum(recurrenceFrequencies).default("MONTHLY"),

  nextDueDate: dueDateInputSchema,

  accountId: z.string().uuid("Conta inválida."),

  categoryId: z
    .string()
    .uuid("Categoria inválida.")
    .optional()
    .nullable()
});

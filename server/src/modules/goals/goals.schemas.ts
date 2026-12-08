import { z } from "zod";

const normalizedDateSchema = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00.000Z`
      : value,
  z.coerce.date().nullable().optional()
);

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

  deadline: normalizedDateSchema
});

// Atualização de meta
export const updateGoalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome precisa ter pelo menos 2 caracteres.")
    .max(100, "O nome deve ter no máximo 100 caracteres.")
    .optional(),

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
    .max(999999999999.99)
    .optional(),

  currentAmount: z.coerce
    .number()
    .finite()
    .min(0, "O valor guardado não pode ser negativo.")
    .max(999999999999.99)
    .optional(),

  deadline: normalizedDateSchema
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

// Aporte ou resgate em uma meta vinculado a uma conta
export const goalMovementSchema = z.object({
  accountId: z.string().uuid("Conta inválida."),

  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto."),

  description: z
    .string()
    .trim()
    .max(120, "A descrição deve ter no máximo 120 caracteres.")
    .nullable()
    .optional(),

  date: normalizedDateSchema
});

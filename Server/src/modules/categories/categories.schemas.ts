
import { z } from "zod";

const categoryTypes = ["INCOME", "EXPENSE"] as const;

// Validação para criar categoria
export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome precisa ter pelo menos 2 caracteres.")
    .max(60, "O nome deve ter no máximo 60 caracteres."),

  type: z.enum(categoryTypes),

  color: z
    .string()
    .regex(
      /^#[0-9A-Fa-f]{6}$/,
      "Informe uma cor hexadecimal válida."
    )
    .default("#64748b")
});

// Validação para atualizar categoria
export const updateCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome precisa ter pelo menos 2 caracteres.")
    .max(60, "O nome deve ter no máximo 60 caracteres.")
    .optional(),

  color: z
    .string()
    .regex(
      /^#[0-9A-Fa-f]{6}$/,
      "Informe uma cor hexadecimal válida."
    )
    .optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);


import { z } from "zod";

// Validação para criar transferência
export const createTransferSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Informe um valor válido.")
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99, "O valor informado é muito alto."),

  description: z
    .string()
    .trim()
    .max(120, "A descrição deve ter no máximo 120 caracteres.")
    .optional(),

  fromAccountId: z
    .string()
    .uuid("Conta de origem inválida."),

  toAccountId: z
    .string()
    .uuid("Conta de destino inválida.")
}).refine(
  (data) => data.fromAccountId !== data.toAccountId,
  {
    message: "A conta de origem e destino devem ser diferentes.",
    path: ["toAccountId"]
  }
);

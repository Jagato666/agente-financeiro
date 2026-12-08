
import { z } from "zod";

// Tipos de contas disponíveis
const accountTypes = [
  "CHECKING",
  "SAVINGS",
  "CASH",
  "INVESTMENT"
] as const;

// Validação para criar uma conta
export const createAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da conta precisa ter pelo menos 2 caracteres.")
    .max(60, "O nome da conta deve ter no máximo 60 caracteres."),

  type: z.enum(accountTypes),

  openingBalance: z.coerce
    .number()
    .finite("Informe um saldo válido.")
    .min(0, "O saldo inicial não pode ser negativo.")
    .max(999999999999, "Saldo inicial muito alto.")
});

// Validação para atualizar uma conta
export const updateAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da conta precisa ter pelo menos 2 caracteres.")
    .max(60, "O nome da conta deve ter no máximo 60 caracteres.")
    .optional(),

  type: z.enum(accountTypes).optional(),

  isActive: z.boolean().optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

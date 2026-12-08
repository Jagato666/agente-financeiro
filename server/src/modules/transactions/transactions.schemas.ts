
import { z } from "zod";

// Tipos de movimentação
const transactionTypes = ["INCOME", "EXPENSE"] as const;

// Situação da movimentação
const transactionStatuses = ["PENDING", "PAID"] as const;

const normalizedDateInputSchema = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00.000Z`
      : value,
  z.coerce.date().optional().nullable()
);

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
    .nullable(),

  paidAt: normalizedDateInputSchema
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
    .nullable(),

  paidAt: normalizedDateInputSchema
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

// Validação para confirmar pagamento com data opcional
export const payTransactionSchema = z.object({
  paidAt: normalizedDateInputSchema
});

const allowedReceiptMimes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
] as const;

// Validação para filtros de listagem de movimentações
export const listTransactionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  type: z.enum(transactionTypes).optional(),
  status: z.enum(["PENDING", "PAID", "CANCELLED"] as const).optional(),
  categoryId: z
    .union([z.literal("NONE"), z.string().uuid("Categoria inválida.")])
    .optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inicial inválida.")
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data final inválida.")
    .optional()
});

// Validação para anexar comprovante
export const receiptUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "Nome do arquivo inválido.")
    .max(180, "Nome do arquivo muito longo."),
  mimeType: z.enum(allowedReceiptMimes),
  dataBase64: z.string().min(1, "Arquivo vazio.")
});


import { z } from "zod";

const cardTypes = {
  name: z.string().trim().min(2).max(60),
  brand: z.string().trim().max(40).nullable().optional(),
  creditLimit: z.coerce.number().finite().positive().max(999999999999.99),
  closingDay: z.coerce.number().int().min(1).max(31),
  dueDay: z.coerce.number().int().min(1).max(31)
};

// Cadastro de cartão
export const createCreditCardSchema = z.object({
  name: cardTypes.name,
  brand: cardTypes.brand,
  creditLimit: cardTypes.creditLimit,
  closingDay: cardTypes.closingDay,
  dueDay: cardTypes.dueDay
});

// Atualização de cartão
export const updateCreditCardSchema = z.object({
  name: cardTypes.name.optional(),
  brand: cardTypes.brand,
  creditLimit: cardTypes.creditLimit.optional(),
  closingDay: cardTypes.closingDay.optional(),
  dueDay: cardTypes.dueDay.optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  "Informe pelo menos um campo para atualizar."
);

// Cadastro de compra
export const createCardPurchaseSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, "A descrição precisa ter pelo menos 2 caracteres.")
    .max(120, "A descrição deve ter no máximo 120 caracteres."),

  totalAmount: z.coerce
    .number()
    .finite()
    .positive("O valor precisa ser maior que zero.")
    .max(999999999999.99),

  installments: z.coerce
    .number()
    .int("O número de parcelas precisa ser inteiro.")
    .min(1, "A compra precisa ter pelo menos uma parcela.")
    .max(48, "O limite é de 48 parcelas."),

  purchaseDate: z.coerce.date().optional()
});

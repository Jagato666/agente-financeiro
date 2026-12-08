
import { z } from "zod";

// Validação para pagamento de fatura
export const payInvoiceSchema = z.object({
  accountId: z.string().uuid("Conta bancária inválida.")
});

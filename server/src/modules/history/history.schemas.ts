
import { z } from "zod";

// Filtros para consultar o histórico
export const historyQuerySchema = z.object({
  action: z.enum([
    "CREATE",
    "UPDATE",
    "DELETE",
    "PAY",
    "CANCEL",
    "REVERSE",
    "TRANSFER"
  ]).optional(),

  entityType: z.string().trim().min(1).max(80).optional(),

  startDate: z.coerce.date().optional(),

  endDate: z.coerce.date().optional(),

  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(20)
}).refine(
  (data) =>
    !data.startDate ||
    !data.endDate ||
    data.startDate <= data.endDate,
  {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["startDate"]
  }
);

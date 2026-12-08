
import { Request, Response, NextFunction } from "express";

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.error("Erro na aplicação:", error);

  return res.status(500).json({
    success: false,
    message: "Ocorreu um erro interno no servidor."
  });
}

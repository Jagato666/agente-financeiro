
import app from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, () => {
  console.log(`
  ===================================
    AGENTE FINANCEIRO
    Servidor iniciado com sucesso!
    Porta: ${env.PORT}
    Ambiente: ${env.NODE_ENV}
  ===================================
  `);
});

// Encerramento seguro do servidor
process.on("SIGINT", () => {
  console.log("Encerrando servidor...");

  server.close(() => {
    console.log("Servidor encerrado.");
    process.exit(0);
  });
});

process.on("SIGTERM", () => {
  console.log("Encerrando servidor...");

  server.close(() => {
    console.log("Servidor encerrado.");
    process.exit(0);
  });
});

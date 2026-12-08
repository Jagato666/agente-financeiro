
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL não configurada"),

  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET deve ter pelo menos 32 caracteres"),

  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173,https://jagato666.github.io")
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Erro nas variáveis de ambiente:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;

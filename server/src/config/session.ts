
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { Pool } from "pg";

import { env } from "./env.js";

const isProduction = env.NODE_ENV === "production";

// Conexão com PostgreSQL para armazenar as sessões
const sessionPool = new Pool({
  connectionString: env.DATABASE_URL,
  ...(isProduction ? { ssl: { rejectUnauthorized: false } } : {})
});

// Integração entre Express Session e PostgreSQL
const PgSession = connectPgSimple(session);

// Configuração das sessões
export const sessionMiddleware = session({
  store: new PgSession({
    pool: sessionPool,
    tableName: "user_sessions",
    createTableIfMissing: true
  }),

  secret: env.SESSION_SECRET,

  proxy: isProduction,
  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
});

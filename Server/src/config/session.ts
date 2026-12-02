
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { Pool } from "../../node_modules/@types/pg/index.js";

import { env } from "./env.js";

// Conexão com PostgreSQL para armazenar as sessões
const sessionPool = new Pool({
  connectionString: env.DATABASE_URL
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

  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
});

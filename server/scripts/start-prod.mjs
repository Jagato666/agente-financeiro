import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL || "";
const directUrl = dbUrl.includes("-pooler.")
  ? dbUrl.replace("-pooler.", ".")
  : dbUrl;

if (dbUrl !== directUrl) {
  console.log(
    "Executando prisma migrate deploy via endpoint direto do Neon (sem -pooler)..."
  );
} else {
  console.log("Executando prisma migrate deploy...");
}

execSync("npx prisma migrate deploy", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: directUrl
  }
});

await import("../dist/server.js");

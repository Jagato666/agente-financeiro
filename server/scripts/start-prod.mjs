import { spawnSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL || "";
const directUrl = dbUrl.includes("-pooler.")
  ? dbUrl.replace("-pooler.", ".")
  : dbUrl;

function runMigrate(targetUrl, label) {
  console.log(`Executando prisma migrate deploy (${label})...`);
  return spawnSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    shell: true,
    env: {
      ...process.env,
      DATABASE_URL: targetUrl,
      PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: "1"
    }
  });
}

let result =
  directUrl !== dbUrl
    ? runMigrate(directUrl, "endpoint direto sem -pooler")
    : runMigrate(dbUrl, "DATABASE_URL");

if (result.status !== 0 && directUrl !== dbUrl) {
  console.log(
    "Fallback: tentando prisma migrate deploy pela DATABASE_URL original (sem advisory lock)..."
  );
  result = runMigrate(dbUrl, "DATABASE_URL original");
}

if (result.status !== 0) {
  console.error(`prisma migrate deploy falhou com status ${result.status}`);
  process.exit(result.status ?? 1);
}

await import("../dist/server.js");

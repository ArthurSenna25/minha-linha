import { defineConfig } from "drizzle-kit";

// Só gera SQL a partir do schema. Aplicar no Supabase é passo manual e aprovado
// (scripts/migrar.ts), nunca automático no build.
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});

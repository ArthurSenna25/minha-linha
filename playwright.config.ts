import { defineConfig } from "@playwright/test";
import { E2E } from "./e2e/apoio/dados";

export default defineConfig({
  testDir: "e2e",
  webServer: [
    {
      // Postgres em memória com as migrações reais (não toca no Supabase).
      command: "pnpm exec tsx e2e/apoio/banco-teste.ts",
      port: E2E.portaBanco,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm build && pnpm exec next start -p ${E2E.portaApp}`,
      url: E2E.baseURL,
      reuseExistingServer: false,
      timeout: 240_000,
      // Variáveis do processo têm prioridade sobre o .env.local.
      env: {
        DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${E2E.portaBanco}/postgres`,
        BETTER_AUTH_SECRET: E2E.secret,
        BETTER_AUTH_URL: E2E.baseURL,
        // Chave falsa: nenhum teste e2e chega ao Geoapify de verdade nem gasta crédito.
        GEOAPIFY_API_KEY: "e2e-sem-chave",
        LIMITE_NO_BANCO: "1",
        DB_TESTE_PGLITE: "1",
      },
    },
  ],
  // Quatro navegadores juntos no mesmo banco em memória: dá folga para as gravações terminarem.
  expect: { timeout: 12_000 },
  // Sem service worker nos testes (ele pegaria os pedidos antes do page.route); o pwa.spec liga de propósito.
  use: { baseURL: E2E.baseURL, serviceWorkers: "block" },
  // Cada projeto finge um IP diferente, para o limite por IP não somar entre eles.
  projects: [
    { name: "chromium-360", use: { browserName: "chromium", viewport: { width: 360, height: 800 }, extraHTTPHeaders: { "x-forwarded-for": "10.0.0.1" } } },
    { name: "chromium-390", use: { browserName: "chromium", viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" } } },
    { name: "webkit-360", use: { browserName: "webkit", viewport: { width: 360, height: 800 }, extraHTTPHeaders: { "x-forwarded-for": "10.0.0.3" } } },
    { name: "webkit-390", use: { browserName: "webkit", viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": "10.0.0.4" } } },
  ],
});

import { expect, test } from "@playwright/test";

// Instalar o app: o manifest precisa apontar para ícones que existem de verdade (antes o ícone ficava vazio).
test("manifest e ícones do app instalável existem e são imagens", async ({ request, page }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  const icones = m.icons as { src: string; sizes: string; purpose?: string }[];
  expect(icones.some((i) => i.sizes === "192x192")).toBe(true);
  expect(icones.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
  expect(icones.some((i) => i.purpose === "maskable")).toBe(true);
  for (const i of icones) {
    const r = await request.get(i.src);
    expect(r.status(), i.src).toBe(200);
    expect(r.headers()["content-type"], i.src).toContain("image/png");
    expect((await r.body()).length, i.src).toBeGreaterThan(1000);
  }
  await page.goto("/entrar");
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect(apple).toBeTruthy();
  expect((await request.get(apple!)).status()).toBe(200);
});

// Sem sinal o app não mostra a tela de erro do navegador: abre o aviso, e só arquivos do app ficam guardados (nenhuma página de usuário).
test.describe("service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("guarda só arquivos do app e mostra o aviso offline sem cachear páginas", async ({ page, context }, info) => {
    await page.goto("/entrar");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.reload(); // o SW já controla: os arquivos desta carga entram no cache

    const guardados = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) urls.push(new URL(r.url).pathname);
      return urls;
    });
    expect(guardados).toContain("/offline.html");
    // Nada de página de usuário nem dado: só a tela sem sinal (igual para todos), /_next/static, ícones, mapa e tiles.
    expect(guardados.filter((u) => !/^\/(_next\/static\/|maplibre\/|api\/tiles\/|icon-\d+\.png$|offline\.html$|sem-sinal$)/.test(u))).toEqual([]);

    await context.setOffline(true);
    await page.goto("/inicio").catch(() => undefined);
    await expect(page.getByRole("heading", { name: "Sem sinal agora" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await page.screenshot({ path: `test-results/telas/offline-${info.project.name}.png` });
    await context.setOffline(false);
  });
});

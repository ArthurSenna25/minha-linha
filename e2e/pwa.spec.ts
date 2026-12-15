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

import { expect, test } from "@playwright/test";

test("página inicial abre e cabe na tela", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Minha Linha/ })).toBeVisible();
  const cabe = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(cabe).toBe(true);
});

test("manifest declara o app instalável", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ short_name: "Minha Linha", display: "standalone", lang: "pt-BR" });
});

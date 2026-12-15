import { expect, test } from "@playwright/test";

test("design system: componentes aparecem e cabem na tela", async ({ page }) => {
  await page.goto("/design");
  await expect(page.getByRole("heading", { name: "Design system" })).toBeVisible();
  await expect(page.getByText("Próxima parada").first()).toBeVisible();
  const cabe = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(cabe).toBe(true);
  // Botão primário com 64 px e secundário com 56 px.
  const prim = await page.getByRole("button", { name: "Abrir no Waze" }).first().boundingBox();
  const sec = await page.getByRole("button", { name: "Não feita" }).first().boundingBox();
  expect(prim?.height).toBeGreaterThanOrEqual(64);
  expect(sec?.height).toBeGreaterThanOrEqual(56);
});

test("design system: 'Não feita' abre a folha e Esc fecha", async ({ page }) => {
  await page.goto("/design");
  await page.getByRole("button", { name: "Não feita" }).first().click();
  const folha = page.getByRole("dialog", { name: "Por que não foi feita?" });
  await expect(folha).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(folha).toBeHidden();
});

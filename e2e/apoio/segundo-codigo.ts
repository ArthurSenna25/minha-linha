import { expect, type Page } from "@playwright/test";
import { E2E } from "./dados";
import { codigoDoApp } from "./totp";

/** Primeiro acesso do administrador: o app só abre depois de ligar o segundo código. Devolve a chave e os de reserva. */
export async function ligarSegundoCodigo(page: Page, foto: (nome: string) => Promise<void> = async () => {}) {
  await expect(page).toHaveURL(/\/ajustes\/conta\/codigo$/);
  await foto("codigo-comecar");
  await page.getByLabel("Sua senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Começar" }).click();
  const link = new URL((await page.getByRole("link", { name: /Abrir no app de senhas/ }).getAttribute("href"))!);
  await expect(page.getByRole("img", { name: /ler com a câmera/ }).locator("svg")).toBeVisible();
  await foto("codigo-chave");
  const chave = link.searchParams.get("secret")!;
  await page.getByLabel("Código de 6 números").fill(codigoDoApp(chave));
  await page.getByRole("button", { name: "Ligar o segundo código" }).click();
  await expect(page.getByRole("heading", { name: "Guarde os códigos de reserva" })).toBeVisible();
  await foto("codigo-reserva");
  const reserva = await page.getByRole("status").getByRole("listitem").allInnerTexts();
  await page.getByRole("button", { name: "Já guardei" }).click();
  await expect(page).toHaveURL(/\/empresas$/);
  return { chave, reserva };
}

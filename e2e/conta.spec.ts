import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioConta } from "./apoio/dados";

async function entrar(page: Page, usuario: string, senha: string) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}
const cabe = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const guardado = (page: Page) => page.evaluate(() => Object.keys(localStorage).sort());

test("troca a senha, derruba o outro aparelho, limpa o celular ao sair e só entra com a nova", async ({ page, browser }, info) => {
  const p = info.project.name;
  const usuario = usuarioConta(p);
  await entrar(page, usuario, E2E.senha);
  await expect(page).toHaveURL(/\/inicio$/);
  const outro = await browser.newContext({ baseURL: E2E.baseURL, extraHTTPHeaders: info.project.use.extraHTTPHeaders });
  const outroCelular = await outro.newPage();
  await entrar(outroCelular, usuario, E2E.senha);
  await expect(outroCelular).toHaveURL(/\/inicio$/);

  await page.goto("/ajustes");
  await page.getByRole("link", { name: "Senha e aparelhos" }).click();
  await expect(page.getByText("2 aparelhos")).toBeVisible();
  expect(await cabe(page)).toBe(true);
  await page.screenshot({ path: `test-results/telas/conta-${p}.png`, fullPage: true });

  const form = page.locator("form").first();
  await page.getByLabel("Senha de agora").fill("errada-mesmo-000");
  await page.getByLabel("Senha nova").fill(E2E.senhaNova);
  await page.getByRole("button", { name: "Trocar a senha" }).click();
  await expect(form.getByRole("alert")).toContainText("A senha de agora não confere");
  await expect(page.getByLabel("Senha nova")).toHaveValue("");

  await page.getByLabel("Mostrar as senhas").check();
  await expect(page.getByLabel("Senha nova")).toHaveAttribute("type", "text");
  await page.getByLabel("Senha de agora").fill(E2E.senha);
  await page.getByLabel("Senha nova").fill(E2E.senhaNova);
  await page.getByRole("button", { name: "Trocar a senha" }).click();
  await expect(form.getByRole("status")).toContainText("Senha trocada");
  await expect(page.getByText("1 aparelho", { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/telas/conta-ok-${p}.png`, fullPage: true });

  await outroCelular.goto("/inicio");
  await expect(outroCelular).toHaveURL(/\/entrar$/);
  await outro.close();

  // Sair apaga o rascunho (nome e endereço de cliente), mas não as marcas ainda não enviadas.
  await page.evaluate(() => {
    localStorage.setItem("ml:rascunho:nova:exemplo", "[]");
    localStorage.setItem("ml:rascunho:nova", "[]");
    localStorage.setItem("ml:marcas:exemplo", "[]");
    localStorage.setItem("ml:saida", "07:30");
  });
  await page.getByRole("button", { name: "Sair de todos os aparelhos" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect.poll(() => guardado(page)).toEqual(["ml:marcas:exemplo"]);

  await entrar(page, usuario, E2E.senha);
  await expect(page.locator("form [role=alert]")).toContainText("não conferem");
  await entrar(page, usuario, E2E.senhaNova);
  await expect(page).toHaveURL(/\/inicio$/);
});

test("rascunho de uma conta não aparece para outra no mesmo celular", async ({ page }, info) => {
  await entrar(page, usuarioConta(info.project.name).replace("conta.", "fotos."), E2E.senha);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.evaluate(() => {
    const lista = JSON.stringify([{ tipo: "entrega", cliente: "Cliente de Outro", endereco: "Rua Exemplo, 1", cidade: "Lins" }]);
    localStorage.setItem("ml:rascunho:nova:outra-pessoa", lista);
    localStorage.setItem("ml:rascunho:nova", lista);
  });
  await page.goto("/linha/nova");
  await expect(page.getByRole("button", { name: "Falar a lista" })).toBeVisible();
  await expect(page.getByText("Você estava conferindo")).toHaveCount(0);
});

test("senha e aparelhos pede login", async ({ page }) => {
  await page.goto("/ajustes/conta");
  await expect(page).toHaveURL(/\/entrar$/);
});

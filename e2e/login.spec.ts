import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioBloqueio, usuarioMotorista } from "./apoio/dados";

/** Preenche e envia, esperando a resposta do servidor antes de seguir. */
async function preencher(page: Page, usuario: string, senha: string) {
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha").fill(senha);
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST"),
    page.getByRole("button", { name: "Entrar" }).click(),
  ]);
}

const alerta = (page: Page) => page.locator("form [role=alert]");

test("sem entrar, o Início manda para a tela Entrar", async ({ page }) => {
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

test("cookie de sessão falso não passa (checagem real no banco)", async ({ page, context }) => {
  await context.addCookies([{ name: "better-auth.session_token", value: "falso.falso", url: E2E.baseURL }]);
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("entra com usuário e senha, vê o Olá, e sai", async ({ page }, info) => {
  await page.goto("/entrar");
  const cabe = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(cabe).toBe(true);
  await page.screenshot({ path: `test-results/telas/entrar-${info.project.name}.png`, fullPage: true });

  // Maiúsculas e espaços em volta do usuário não atrapalham.
  await preencher(page, `  ${usuarioMotorista(info.project.name).toUpperCase()} `, E2E.senha);
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole("heading", { name: "Olá, Motorista" })).toBeVisible();
  const sessao = (await page.context().cookies()).find((c) => c.name.includes("session_token"));
  expect(sessao?.httpOnly).toBe(true);
  // O WebKit do Playwright relata SameSite errado em http://localhost; confere no Chromium.
  if (info.project.name.startsWith("chromium")) expect(sessao?.sameSite).toBe("Lax");
  await page.screenshot({ path: `test-results/telas/inicio-${info.project.name}.png`, fullPage: true });

  // Já entrou: /entrar leva de volta ao Início.
  await page.goto("/entrar");
  await expect(page).toHaveURL(/\/inicio$/);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("senha errada mostra o erro e mantém o usuário digitado", async ({ page }, info) => {
  const usuario = usuarioMotorista(info.project.name);
  await page.goto("/entrar");
  await preencher(page, usuario, "senha-errada-000");
  await expect(alerta(page)).toContainText("Usuário ou senha não conferem");
  await expect(page.getByLabel("Usuário")).toHaveValue(usuario);
  await expect(page.getByLabel("Senha")).toHaveValue("");
  await page.screenshot({ path: `test-results/telas/entrar-erro-${info.project.name}.png`, fullPage: true });
});

test("depois de 5 tentativas bloqueia, mesmo com a senha certa", async ({ page }, info) => {
  const usuario = usuarioBloqueio(info.project.name);
  await page.goto("/entrar");
  for (let i = 0; i < 5; i++) {
    await preencher(page, usuario, `errada-${i}-xxxx`);
    await expect(alerta(page)).toContainText("não conferem");
    // Espera o React limpar o formulário depois da resposta antes de digitar de novo.
    await expect(page.getByLabel("Senha")).toHaveValue("");
  }
  await preencher(page, usuario, E2E.senha);
  await expect(alerta(page)).toContainText("Muitas tentativas");
  await expect(page).toHaveURL(/\/entrar$/);
});

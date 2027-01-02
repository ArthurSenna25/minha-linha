import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { ligarSegundoCodigo } from "./apoio/segundo-codigo";
import { E2E, usuarioAdmin, usuarioConvidado, usuarioMotorista, usuarioResponsavel } from "./apoio/dados";

async function entrar(page: Page, usuario: string) {
  await expect(page).toHaveURL(/\/entrar/);
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}
/** Cada pessoa no próprio aparelho. */
async function aparelho(browser: Browser, info: TestInfo) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, extraHTTPHeaders } = info.project.use;
  return (await browser.newContext({ baseURL: E2E.baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, extraHTTPHeaders })).newPage();
}
async function foto(page: Page, info: TestInfo, nome: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${nome} cabe na largura`).toBe(true);
  await page.screenshot({ path: `test-results/telas/${nome}-${info.project.name}.png`, fullPage: true });
}
/** Lê o link de dentro da mensagem do WhatsApp, como quem recebeu. */
async function linkDoWhats(page: Page) {
  const href = (await page.getByRole("link", { name: "Enviar pelo WhatsApp" }).getAttribute("href"))!;
  const texto = new URL(href).searchParams.get("text")!;
  expect(texto).toContain("vale 48 horas");
  return texto.match(/\/convite\/[\w-]{43}$/)![0];
}

test("empresa, convite, conta nova, confirmação, motorista que já tem conta e desligamento", async ({ page: admin, browser }, info) => {
  test.setTimeout(120_000);
  const p = info.project.name;
  const nomeEmpresa = "Transportadora Exemplo";

  // Administrador do app: cai em Empresas, cria uma e convida o responsável.
  await admin.goto("/entrar");
  await entrar(admin, usuarioAdmin(p));
  await ligarSegundoCodigo(admin);
  await expect(admin).toHaveURL(/\/empresas$/);
  await admin.getByLabel("Nome da empresa nova").fill(nomeEmpresa);
  await admin.getByRole("button", { name: "Criar empresa" }).click();
  await expect(admin.getByRole("heading", { name: nomeEmpresa })).toBeVisible();
  const paginaEmpresa = new URL(admin.url()).pathname;
  await admin.getByLabel("Nome da pessoa").fill("Chefe Exemplo");
  await admin.getByRole("button", { name: "Convidar responsável" }).click();
  const conviteChefe = await linkDoWhats(admin);
  await foto(admin, info, "convite-pronto");

  // Responsável: abre o link, vê o aviso, cria usuário e senha próprios.
  const chefe = await aparelho(browser, info);
  await chefe.goto(conviteChefe);
  await expect(chefe.getByRole("heading", { name: `Convite da ${nomeEmpresa}` })).toBeVisible();
  await expect(chefe.getByText("Sua senha", { exact: true })).toBeVisible();
  await expect(chefe.getByLabel("Seu nome")).toHaveValue("Chefe Exemplo");
  await foto(chefe, info, "convite-criar-conta");
  await chefe.getByLabel("Crie um usuário").fill(usuarioMotorista(p));
  await chefe.getByLabel("Crie uma senha").fill(E2E.senha);
  await chefe.getByRole("button", { name: "Criar conta e aceitar" }).click();
  await expect(chefe.locator("form [role=alert]")).toContainText("Esse usuário já existe");
  await chefe.getByLabel("Crie um usuário").fill(usuarioResponsavel(p));
  await chefe.getByLabel("Crie uma senha").fill(E2E.senha);
  await chefe.getByRole("button", { name: "Criar conta e aceitar" }).click();
  await expect(chefe.getByRole("heading", { name: "Convite aceito" })).toBeVisible();

  // Antes do "é essa pessoa", não vê nada da empresa.
  await chefe.goto("/inicio");
  await expect(chefe.getByText("confirmar que é você")).toBeVisible();
  await foto(chefe, info, "inicio-esperando");
  await chefe.goto(paginaEmpresa);
  await expect(chefe.getByText("Não encontrei essa página")).toBeVisible();

  await admin.reload();
  await expect(admin.getByRole("heading", { name: "É essa pessoa?" })).toBeVisible();
  await foto(admin, info, "confirmar-pessoa");
  await admin.getByRole("button", { name: /Sim, liberar/ }).click();
  await expect(admin.getByText(`Responsável · ${usuarioResponsavel(p)}`)).toBeVisible();

  // Responsável convida um motorista que já tem conta.
  await chefe.goto("/inicio");
  await expect(chefe.getByRole("link", { name: "Montar minha linha" })).toHaveCount(0);
  await chefe.getByRole("link", { name: `Pessoas da ${nomeEmpresa}` }).click();
  await chefe.getByLabel("Nome da pessoa").fill("Motorista Convidado");
  await chefe.getByLabel(/^Motorista/).check();
  await foto(chefe, info, "pessoas-convidar");
  await chefe.getByRole("button", { name: "Criar convite" }).click();
  const conviteMotorista = await linkDoWhats(chefe);

  const motorista = await aparelho(browser, info);
  await motorista.goto(conviteMotorista);
  await expect(motorista.getByText("As linhas que você montar sozinho")).toBeVisible();
  await motorista.getByRole("link", { name: "Já tenho conta" }).click();
  await entrar(motorista, usuarioConvidado(p));
  await expect(motorista).toHaveURL(new RegExp(`${conviteMotorista}$`));
  await expect(motorista.getByRole("button", { name: "Aceitar o convite" })).toBeVisible();
  await foto(motorista, info, "convite-ja-tenho-conta");
  await motorista.getByRole("button", { name: "Aceitar o convite" }).click();
  await expect(motorista.getByRole("heading", { name: "Convite aceito" })).toBeVisible();

  // O mesmo link não serve para outra pessoa.
  const outra = await aparelho(browser, info);
  await outra.goto(conviteMotorista);
  await expect(outra.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();

  await chefe.reload();
  await chefe.getByRole("button", { name: /Sim, liberar/ }).click();
  await expect(chefe.getByText(`Motorista · ${usuarioConvidado(p)}`)).toBeVisible();
  await foto(chefe, info, "pessoas-lista");

  // Motorista: monta linha como sempre, vê a empresa nos Ajustes e não abre as telas dela.
  await motorista.goto("/inicio");
  await expect(motorista.getByRole("link", { name: "Montar minha linha" })).toBeVisible();
  await motorista.goto("/ajustes");
  await expect(motorista.getByText("Você é motorista aqui.")).toBeVisible();
  await foto(motorista, info, "ajustes-empresa");
  for (const tela of [paginaEmpresa, "/empresas"]) {
    await motorista.goto(tela);
    await expect(motorista.getByText("Não encontrei essa página")).toBeVisible();
  }

  // Desligar vale no toque seguinte; o único responsável não consegue sair.
  await chefe.getByRole("button", { name: /Acesso de Motorista Convidado/ }).click();
  await chefe.getByRole("dialog").evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((x) => x.finished)));
  await foto(chefe, info, "mexer-no-acesso");
  await chefe.getByRole("button", { name: "Desligar da empresa" }).click();
  await expect(chefe.getByText(`Motorista · ${usuarioConvidado(p)}`)).toHaveCount(0);
  await motorista.goto("/ajustes");
  await expect(motorista.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  await expect(motorista.getByText("Você é motorista aqui.")).toHaveCount(0);
  await chefe.goto("/ajustes");
  await chefe.getByRole("button", { name: /Sair da empresa/ }).click();
  await chefe.getByRole("dialog").getByRole("button", { name: "Sair da empresa" }).click();
  await expect(chefe.getByRole("dialog").getByRole("alert")).toContainText("único responsável");

  // Suspender fecha a empresa inteira.
  await admin.getByRole("button", { name: "Suspender a empresa" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Suspender" }).click();
  await expect(admin.getByRole("button", { name: "Reativar a empresa" })).toBeVisible();
  await chefe.goto(paginaEmpresa);
  await expect(chefe.getByText("Não encontrei essa página")).toBeVisible();
});

test("telas da empresa pedem login e convite inventado não abre", async ({ page }) => {
  for (const tela of ["/empresas", "/pessoas/00000000-0000-4000-8000-000000000000"]) {
    await page.goto(tela);
    await expect(page).toHaveURL(/\/entrar$/);
  }
  for (const codigo of ["abc", "x".repeat(43)]) {
    await page.goto(`/convite/${codigo}`);
    await expect(page.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();
  }
});

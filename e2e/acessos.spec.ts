import { readFile } from "node:fs/promises";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { E2E, usuarioAdminCodigo, usuarioAvulso, usuarioEquipe, usuarioEsquecido, usuarioPrivado } from "./apoio/dados";
import { ligarSegundoCodigo } from "./apoio/segundo-codigo";
import { codigoDoApp } from "./apoio/totp";

/** Outro IP: somadas às dos outros testes, estas entradas passariam do limite por IP. */
const ip = (info: TestInfo) => ({ "x-forwarded-for": `10.0.20.${info.project.name.replace(/\D/g, "").slice(0, 2)}` });
test.beforeEach(({ page }, info) => page.setExtraHTTPHeaders(ip(info)));

async function entrar(page: Page, usuario: string, senha: string = E2E.senha) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}
async function aparelho(browser: Browser, info: TestInfo) {
  return (await browser.newContext({ baseURL: E2E.baseURL, viewport: info.project.use.viewport, extraHTTPHeaders: ip(info), serviceWorkers: "block" })).newPage();
}
/** Cabe na largura, alvo de toque de 44 px (menos links no meio do texto), e a foto para conferir. */
async function foto(page: Page, info: TestInfo, nome: string) {
  await expect(page.getByText("Carregando…")).toHaveCount(0);
  await expect(page.locator("main h1").first()).toBeVisible();
  const r = await page.evaluate(() => ({
    cabe: document.documentElement.scrollWidth <= window.innerWidth,
    pequenos: [...document.querySelectorAll<HTMLElement>("main a, main button, main input:not([type=checkbox], [type=radio])")].filter((e) => e.offsetHeight > 0 && e.offsetHeight < 44 && !e.closest("p")).map((e) => e.textContent),
  }));
  expect(r, nome).toEqual({ cabe: true, pequenos: [] });
  await page.screenshot({ path: `test-results/telas/${nome}-${info.project.name}.png`, fullPage: true });
}
const folhaParada = (page: Page) => page.getByRole("dialog").evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((x) => x.finished)));
const linkDoWhats = async (page: Page) => new URL((await page.getByRole("link", { name: "Enviar pelo WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!.match(/\/senha\/[\w-]{43}$/)![0];

async function criarSenhaNova(page: Page, link: string) {
  await page.goto(link);
  await page.getByLabel("Senha nova").fill("curta");
  await page.getByRole("button", { name: "Salvar a senha nova" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("pelo menos 12");
  await page.getByLabel("Senha nova").fill(E2E.senhaNova);
  await page.getByRole("button", { name: "Salvar a senha nova" }).click();
  await expect(page.getByRole("heading", { name: "Senha nova salva" })).toBeVisible();
}

test("administrador: liga o segundo código, entra com ele, com um de reserva e gera senha para quem não tem empresa", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const p = info.project.name;
  await entrar(page, usuarioAdminCodigo(p));
  // Sem o código, nenhuma tela de administrador abre.
  await expect(page).toHaveURL(/\/codigo$/);
  await page.goto("/empresas");
  const { chave, reserva } = await ligarSegundoCodigo(page, (n) => foto(page, info, n));
  expect(reserva).toHaveLength(10);
  await foto(page, info, "empresas-senha");

  await page.getByLabel("Usuário da pessoa").fill("nao.existe");
  await page.getByRole("button", { name: "Gerar link de senha nova" }).click();
  await expect(page.getByText("Não achei uma conta ativa")).toBeVisible();
  await page.getByLabel("Usuário da pessoa").fill(usuarioAvulso(p));
  await page.getByRole("button", { name: "Gerar link de senha nova" }).click();
  const link = await linkDoWhats(page);
  const avulso = await aparelho(browser, info);
  await criarSenhaNova(avulso, link);
  await avulso.goto(link);
  await expect(avulso.getByRole("heading", { name: "Este link não vale mais" })).toBeVisible();
  await foto(avulso, info, "senha-link-vencido");
  await entrar(avulso, usuarioAvulso(p), E2E.senhaNova);
  await expect(avulso).toHaveURL(/\/inicio$/);

  await page.getByRole("button", { name: "Sair" }).click();
  await entrar(page, usuarioAdminCodigo(p));
  await expect(page.getByRole("heading", { name: "Falta o código" })).toBeVisible();
  await foto(page, info, "entrar-codigo");
  await page.goto("/empresas"); // a senha sozinha não abriu nada
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto("/entrar/codigo");
  await page.getByLabel("Código de 6 números").fill(codigoDoApp(chave) === "123456" ? "654321" : "123456");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("não confere");
  await page.getByLabel("Código de 6 números").fill(codigoDoApp(chave));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/empresas$/);
  await page.goto("/ajustes/conta");
  await expect(page.getByText("Ligou o segundo código")).toBeVisible();

  const outro = await aparelho(browser, info);
  await entrar(outro, usuarioAdminCodigo(p));
  await outro.getByRole("button", { name: "Estou sem o celular" }).click();
  await outro.getByLabel("Código de reserva").fill(reserva[0]);
  await outro.getByRole("button", { name: "Entrar" }).click();
  await expect(outro).toHaveURL(/\/empresas$/);
});

test("responsável: vê quem está parado, manda link de senha nova e acompanha no histórico", async ({ page, browser }, info) => {
  const p = info.project.name;
  await entrar(page, usuarioEquipe(p));
  await page.getByRole("link", { name: `Pessoas da ${E2E.empresaDosAcessos}` }).click();
  await expect(page.getByText("Parado há 40 dias")).toBeVisible();
  await foto(page, info, "pessoas-parado");
  await page.getByRole("button", { name: /Acesso de Davi/ }).click();
  await folhaParada(page);
  await foto(page, info, "acesso-folha");
  await page.getByRole("button", { name: "Esqueceu a senha: gerar link" }).click();
  await expect(page.getByText("Link pronto")).toBeVisible();
  await foto(page, info, "acesso-link-pronto");
  const link = await linkDoWhats(page);

  const davi = await aparelho(browser, info);
  await davi.goto(link);
  await expect(davi.getByText("Quem mandou o link: Chefe Exemplo")).toBeVisible();
  await foto(davi, info, "senha-nova");
  await criarSenhaNova(davi, link);
  await foto(davi, info, "senha-pronta");
  await entrar(davi, usuarioEsquecido(p), E2E.senhaNova);
  await expect(davi).toHaveURL(/\/inicio$/);
  await davi.goto("/ajustes/conta");
  await expect(davi.getByText("Chefe Exemplo gerou um link de senha nova para você")).toBeVisible();
  await foto(davi, info, "conta-historico");

  await page.reload();
  await expect(page.getByText("Usou hoje")).toBeVisible();
  await page.getByRole("link", { name: "Histórico de acessos" }).click();
  await expect(page.getByText("Chefe Exemplo gerou um link de senha nova para Davi Exemplo")).toBeVisible();
  await foto(page, info, "historico");
  const empresa = new URL(page.url()).pathname;
  await davi.goto(empresa);
  await expect(davi.getByText("Não encontrei essa página")).toBeVisible();
  // No computador.
  for (const [nome, tela] of [["pessoas-pc", empresa.replace("/historico", "")], ["historico-pc", empresa]] as const) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(tela);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await foto(page, info, nome);
  }
});

test("privacidade: aviso, autorização da leitura, cópia e exclusão da conta", async ({ page, request }, info) => {
  const p = info.project.name;
  await page.goto("/entrar");
  await page.getByRole("link", { name: "Privacidade" }).click();
  await expect(page.getByRole("heading", { name: "Seus dados no Minha Linha" })).toBeVisible();
  await foto(page, info, "privacidade");

  await entrar(page, usuarioPrivado(p));
  await expect(page.getByRole("region", { name: "Aviso de privacidade" })).toBeVisible();
  await foto(page, info, "inicio-aviso");
  await page.getByRole("button", { name: "Entendi" }).click();
  await expect(page.getByRole("region", { name: "Aviso de privacidade" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: "Montar minha linha" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Aviso de privacidade" })).toHaveCount(0);

  // Sem autorização a lista não sai, nem chamando direto.
  const direto = await page.request.post("/api/extrair", { multipart: { texto: "entrega rua exemplo 1" } });
  expect(direto.status()).toBe(403);
  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await expect(page.getByRole("heading", { name: "Posso ler a lista para você?" })).toBeVisible();
  await foto(page, info, "autorizar-leitura");
  await page.getByRole("button", { name: "Autorizar e continuar" }).click();
  await expect(page.getByLabel("Lista do dia")).toBeVisible();

  await page.goto("/ajustes");
  await page.getByRole("link", { name: "Seus dados e privacidade" }).click();
  await expect(page.getByText("Autorizada.")).toBeVisible();
  await foto(page, info, "seus-dados");
  await page.getByRole("button", { name: "Deixar de autorizar" }).click();
  await expect(page.getByText("Não autorizada.")).toBeVisible();
  await page.goto("/linha/nova");
  await page.getByRole("button", { name: "Falar a lista" }).click();
  await page.getByRole("button", { name: "Não, vou digitar" }).click();
  await expect(page.getByRole("heading", { name: "Posso ler a lista para você?" })).toHaveCount(0);

  await page.goto("/ajustes/privacidade");
  const [arquivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Baixar meus dados" }).click()]);
  const dados = JSON.parse(await readFile(await arquivo.path(), "utf8"));
  expect(dados.conta).toMatchObject({ nome: "Privado Exemplo", usuario: usuarioPrivado(p) });
  expect((await request.get("/api/meus-dados")).status()).toBe(401);

  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await folhaParada(page);
  await foto(page, info, "excluir-conta");
  await page.getByLabel("Sua senha").fill("errada-mesmo-000");
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("não confere");
  await page.getByLabel("Sua senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, usuarioPrivado(p));
  await expect(page.locator("form [role=alert]")).toContainText("não conferem");
});

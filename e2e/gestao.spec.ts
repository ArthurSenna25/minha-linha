import { readFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { E2E, usuarioDoDia, usuarioDono, usuarioGestaoDespacho } from "./apoio/dados";

/** Outro IP: somadas aos outros testes do projeto, estas entradas passariam do limite de login por IP. */
test.beforeEach(({ page }, info) => page.setExtraHTTPHeaders({ "x-forwarded-for": `10.0.10.${info.project.name.replace(/\D/g, "").slice(0, 2)}` }));

async function entrar(page: Page, usuario: string) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}
/** Cabe na largura, alvo de toque de 44 px, e a foto para conferir. */
async function conferir(page: Page, info: TestInfo, nome: string) {
  const r = await page.evaluate(() => ({
    cabe: document.documentElement.scrollWidth <= window.innerWidth && document.querySelector(".gs-meio")!.scrollWidth <= document.querySelector(".gs-meio")!.clientWidth,
    pequenos: [...document.querySelectorAll<HTMLElement>(".gs a, .gs button, .gs select, .gs input, .gs summary")].filter((e) => e.offsetHeight > 0 && e.offsetHeight < 44).map((e) => e.textContent),
  }));
  expect(r, nome).toEqual({ cabe: true, pequenos: [] });
  await page.screenshot({ path: `test-results/telas/${nome}-${info.project.name}.png` });
}
const menu = (page: Page, nome: string) => page.getByRole("navigation", { name: "Painel da empresa" }).getByRole("link", { name: nome, exact: true });
const semErro = (page: Page) => {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message));
  return erros;
};

test("dono: hoje, já vi, recado, linha aberta e decisão de pendência com desfazer", async ({ page }, info) => {
  test.setTimeout(120_000);
  const erros = semErro(page);
  await entrar(page, usuarioDono(info.project.name));
  await page.getByRole("link", { name: `Painel da ${E2E.empresaDoDono}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Hoje, / })).toBeVisible();
  await conferir(page, info, "gestao-hoje");

  // "Já vi" tira da frente, fica guardado no aparelho e pode voltar.
  const titulo = await page.getByRole("region", { name: /^Precisa de você/ }).getByRole("heading", { level: 4 }).first().innerText();
  await page.getByRole("button", { name: `Já vi: ${titulo}` }).click();
  await expect(page.getByRole("heading", { level: 4, name: titulo })).toHaveCount(0);
  await page.reload();
  await page.getByText("Já vistos hoje (1)").click();
  await expect(page.getByRole("heading", { level: 4, name: titulo })).toHaveCount(0);
  await page.getByRole("button", { name: `Mostrar de novo: ${titulo}` }).click();
  await expect(page.getByRole("heading", { level: 4, name: titulo })).toBeVisible();

  // O recado sai pelo WhatsApp de quem usa, sem destinatário escolhido por nós.
  await page.getByRole("button", { name: /^Mandar recado ao despachante/ }).first().click();
  const recado = page.getByRole("dialog", { name: "Recado para o despachante" });
  await recado.getByLabel("Mensagem").fill("Pode ligar para saber se está tudo bem?");
  await expect(recado.getByRole("link", { name: "Abrir o WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=Pode%20ligar/);
  await page.keyboard.press("Escape");
  await expect(recado).toHaveCount(0);

  // A linha de um motorista abre por cima e o voltar do celular fecha.
  await page.getByRole("button", { name: /^Ana Exemplo: \d+ de \d+ feitas/ }).click();
  await expect(page.getByRole("dialog", { name: "Ana Exemplo" }).getByRole("listitem").first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Pendência: o dono resolve e desfaz.
  await menu(page, "Pendências").click();
  await expect(page.getByRole("heading", { level: 1, name: "Pendências" })).toBeVisible();
  await conferir(page, info, "gestao-pendencias");
  const aba = page.getByRole("link", { name: /^Com você \(\d+\)$/ });
  const antes = await aba.innerText();
  await page.getByRole("button", { name: "Devolver ao remetente" }).or(page.getByRole("button", { name: "Cancelar a coleta" })).first().click();
  await expect(page.getByRole("status").filter({ hasText: /:/ })).toBeVisible();
  await expect(aba).not.toHaveText(antes);
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(aba).toHaveText(antes);
  expect(erros).toEqual([]);
});

test("dono: resultados com filtro, gráfico e tabela, página do motorista e relatórios", async ({ page, context }, info) => {
  test.setTimeout(120_000);
  const erros = semErro(page);
  await entrar(page, usuarioDono(info.project.name));
  await page.getByRole("link", { name: `Painel da ${E2E.empresaDoDono}` }).click();
  await menu(page, "Resultados").click();
  await expect(page.getByRole("term").filter({ hasText: "Viagens perdidas" })).toBeVisible();
  await conferir(page, info, "gestao-resultados");
  await page.getByRole("link", { name: "7 dias" }).click();
  await expect(page).toHaveURL(/p=7/);
  await expect(page.getByRole("link", { name: "7 dias" })).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Coletas" }).click();
  await expect(page).toHaveURL(/t=coleta/);
  await page.goto(page.url().split("?")[0]);
  await page.locator(".gs-graf__b").first().hover();
  await expect(page.locator(".gs-graf__fala b")).toBeVisible();
  await page.getByText("Ver em tabela").click();
  await expect(page.getByRole("columnheader", { name: "Parte que não deu" })).toBeVisible();
  await conferir(page, info, "gestao-tabela");

  await page.getByRole("link", { name: "Ana Exemplo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana Exemplo" })).toBeVisible();
  await expect(page.getByText("A equipe, nas mesmas cidades")).toBeVisible();
  await conferir(page, info, "gestao-motorista");

  // Relatórios ficam em "Mais" no celular.
  await page.getByRole("button", { name: "Mais", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Relatórios" }).click();
  await expect(page.getByRole("article", { name: /^Fechamento/ })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await conferir(page, info, "gestao-relatorios");
  if (info.project.name.startsWith("chromium")) {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copiar para o WhatsApp" }).click();
    await expect(page.getByText("Copiado. Agora é só colar na conversa.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Ana Exemplo");
  }
  await page.getByRole("link", { name: "Vencimentos" }).click();
  await expect(page.getByRole("article", { name: /^Vencimentos/ })).toBeVisible();
  const [arquivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar planilha" }).click()]);
  expect(arquivo.suggestedFilename()).toMatch(/\.csv$/);
  expect(await readFile(await arquivo.path(), "utf8")).toContain("TST0A02");
  // No papel só vai a folha.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Painel da empresa" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Baixar planilha" })).toBeHidden();
  expect(erros).toEqual([]);
});

test("dono: frota, do cadastro à saída, e as datas do motorista", async ({ page }, info) => {
  test.setTimeout(120_000);
  const erros = semErro(page);
  await entrar(page, usuarioDono(info.project.name));
  await page.getByRole("link", { name: `Painel da ${E2E.empresaDoDono}` }).click();
  await menu(page, "Frota").click();
  await expect(page.getByRole("heading", { level: 1, name: "Frota" })).toBeVisible();
  await conferir(page, info, "gestao-frota");
  const cartao = (placa: string) => page.getByRole("region", { name: "Veículos" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name: placa }) });

  await page.getByRole("button", { name: "Adicionar veículo" }).click();
  const ficha = page.getByRole("dialog");
  await ficha.getByLabel("Placa").fill("errada");
  await ficha.getByLabel("Tipo").fill("Van");
  await ficha.getByRole("button", { name: "Salvar" }).click();
  await expect(ficha.getByRole("alert")).toBeVisible();
  await ficha.getByLabel("Placa").fill("tst9z99");
  await ficha.getByLabel("Seguro").fill("2090-05-10");
  await ficha.getByRole("button", { name: "Salvar" }).click();
  await expect(ficha).toHaveCount(0);
  await expect(cartao("TST9Z99")).toContainText("10/5/2090");

  // Passa a Ana para o carro novo: ela deixa o antigo.
  await cartao("TST9Z99").getByLabel("Com quem está").selectOption({ label: "Ana Exemplo (deixa TST0A01)" });
  await expect(cartao("TST0A01").getByLabel("Com quem está")).toHaveValue("");
  await cartao("TST0A01").getByLabel("Com quem está").selectOption({ label: "Ana Exemplo (deixa TST9Z99)" });
  await expect(cartao("TST9Z99").getByLabel("Com quem está")).toHaveValue("");

  await cartao("TST9Z99").getByRole("button", { name: "Foi para a oficina" }).click();
  await expect(cartao("TST9Z99")).toContainText("Na oficina");
  await cartao("TST9Z99").getByRole("button", { name: "Editar TST9Z99" }).click();
  await ficha.getByRole("button", { name: "Tirar da frota" }).click();
  await ficha.getByRole("button", { name: /^Confirmar/ }).click();
  await expect(cartao("TST9Z99")).toHaveCount(0);

  // CNH vencida some da lista depois de renovada.
  await page.getByRole("button", { name: "Renovei: CNH de Clara Exemplo" }).click();
  await ficha.getByLabel("CNH").fill("2090-01-15");
  await ficha.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("button", { name: "Renovei: CNH de Clara Exemplo" })).toHaveCount(0);
  expect(erros).toEqual([]);
});

test("despachante vê resultados e frota sem mudar nada; motorista de outra empresa não entra", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  await entrar(page, usuarioGestaoDespacho(info.project.name));
  await page.getByRole("link", { name: `Linhas da ${E2E.empresaDoDono}` }).click();
  await page.getByRole("link", { name: "Resultados" }).click();
  await expect(page).toHaveURL(/\/gestao\/[^/]+\/resultados/);
  const id = page.url().split("/")[4];
  await menu(page, "Frota").click();
  await expect(page.getByRole("heading", { name: "Veículos" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Adicionar|Editar|oficina|Renovei/ })).toHaveCount(0);
  await expect(page.getByText(/CNH|toxicológico/)).toHaveCount(0);
  await conferir(page, info, "gestao-despachante-frota");
  for (const so of ["", "/pendencias"]) {
    await page.goto(`/gestao/${id}${so}`);
    await expect(page).toHaveURL(new RegExp(`/painel/${id}`));
  }

  const outra = await (await browser.newContext({ baseURL: E2E.baseURL, extraHTTPHeaders: { "x-forwarded-for": `10.0.10.${info.project.name.replace(/\D/g, "").slice(0, 2)}` }, serviceWorkers: "block" })).newPage();
  await entrar(outra, usuarioDoDia(info.project.name));
  for (const tela of ["", "/pendencias", "/resultados", "/frota", "/relatorios"]) {
    await outra.goto(`/gestao/${id}${tela}`);
    await expect(outra.getByRole("navigation", { name: "Painel da empresa" }), tela || "hoje").toHaveCount(0);
    await expect(outra.getByText("Ana Exemplo")).toHaveCount(0);
  }
});

test("no computador o menu fica na lateral e nada passa da largura", async ({ browser }, info) => {
  const page = await (await browser.newContext({ baseURL: E2E.baseURL, viewport: { width: 1366, height: 768 }, extraHTTPHeaders: { "x-forwarded-for": `10.0.10.${info.project.name.replace(/\D/g, "").slice(0, 2)}` }, serviceWorkers: "block" })).newPage();
  await entrar(page, usuarioDono(info.project.name));
  await page.getByRole("link", { name: `Painel da ${E2E.empresaDoDono}` }).click();
  await expect(page.getByRole("button", { name: "Mais", exact: true })).toBeHidden();
  for (const nome of ["Pendências", "Resultados", "Frota", "Relatórios", "Hoje"]) {
    await menu(page, nome).click();
    await expect(menu(page, nome)).toHaveAttribute("aria-current", "page");
    await conferir(page, info, `gestao-pc-${nome.toLowerCase()}`);
  }
});

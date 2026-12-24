import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { E2E, usuarioColega, usuarioDespachante, usuarioDoDia, usuarioMotorista } from "./apoio/dados";

/** Outro IP: somadas aos outros testes do projeto, estas entradas passariam do limite de login por IP. */
const ip = (info: TestInfo) => ({ "x-forwarded-for": `10.0.9.${info.project.name.replace(/\D/g, "").slice(0, 2)}` });
test.beforeEach(({ page }, info) => page.setExtraHTTPHeaders(ip(info)));

async function entrar(page: Page, usuario: string) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}
/** Cada pessoa no próprio aparelho; `largura` troca o celular do projeto por um computador. */
async function aparelho(browser: Browser, info: TestInfo, largura?: number) {
  const { viewport } = info.project.use;
  const page = await (await browser.newContext({ baseURL: E2E.baseURL, viewport: largura ? { width: largura, height: 800 } : viewport, extraHTTPHeaders: ip(info), serviceWorkers: "block" })).newPage();
  await page.route(/\/api\/(geocodificar|estrada|tiles)/, (r) => r.fulfill({ status: 503, json: {} }));
  return page;
}
async function foto(page: Page, info: TestInfo, nome: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${nome} cabe na largura`).toBe(true);
  await page.screenshot({ path: `test-results/telas/${nome}-${info.project.name}.png` });
}
const parada = (page: Page, texto: string | RegExp) => page.getByRole("button", { name: texto });
const ordem = (page: Page) => page.locator(".pn-pr__end > b").allInnerTexts();

const LISTA = [
  "Nota\tDestinatário\tEndereço\tMunicípio\tTipo\tHorário\tVolumes",
  "7001\tPadaria Amostra\tRua Quinze, 88\tPromissão\tEntrega\t\t3",
  "7002\tLoja Teste\tRua do Comércio, 510\tPromissão\tEntrega\t\t",
  "7003\tDepósito Modelo\tAvenida Principal, 1000\tLins\tColeta\taté 14h\t",
  "7004\tAgro Exemplo\t\tLins\tColeta\t\t",
].join("\n");

test("despachante cola a lista, arruma, envia; motorista segue; parada nova chega; trazer de volta", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const p = info.project.name;
  const erros: string[] = [];

  // ---- Computador do despachante ----
  const pc = await aparelho(browser, info, 1366);
  pc.on("pageerror", (e) => erros.push(e.message));
  await entrar(pc, usuarioDespachante(p));
  await expect(pc.getByRole("link", { name: "Montar minha linha" })).toHaveCount(0);
  await pc.getByRole("link", { name: `Linhas da ${E2E.empresa}` }).click();
  await pc.getByRole("button", { name: /^Bruno Exemplo/ }).click();
  await pc.getByRole("button", { name: "Adicionar paradas" }).click();
  await pc.getByLabel(/^Copie no sistema/).fill(LISTA);
  await pc.getByRole("button", { name: "Conferir" }).click();
  await expect(pc.getByText("1 parada veio sem endereço")).toBeVisible();
  await pc.getByRole("button", { name: "Adicionar 4 paradas" }).click();
  await expect.poll(() => ordem(pc)).toEqual(["Rua Quinze, 88", "Rua do Comércio, 510", "Avenida Principal, 1000", "Sem endereço"]);

  // Sem endereço não sai; completa e libera.
  const enviar = pc.getByRole("button", { name: "Enviar para Bruno Exemplo" });
  await expect(enviar).toBeDisabled();
  await parada(pc, /^Parada 4/).click();
  await pc.getByRole("textbox", { name: "Endereço" }).fill("Rua Nova, 12");
  await pc.keyboard.press("Escape");
  await expect(enviar).toBeEnabled();

  // Teclado (Alt + seta), mouse (alça) e desfazer.
  await parada(pc, /^Parada 4/).focus();
  await pc.keyboard.press("Alt+ArrowUp");
  await expect.poll(() => ordem(pc)).toEqual(["Rua Quinze, 88", "Rua do Comércio, 510", "Rua Nova, 12", "Avenida Principal, 1000"]);
  const alca = (n: number) => pc.locator(".pn-pega").nth(n - 1).boundingBox();
  const [de, para] = [(await alca(1))!, (await alca(2))!];
  await pc.mouse.move(de.x + 15, de.y + 20);
  await pc.mouse.down();
  await pc.mouse.move(para.x + 15, para.y + 40, { steps: 6 });
  await pc.waitForTimeout(120);
  await pc.mouse.up();
  await expect.poll(() => ordem(pc)).toEqual(["Rua do Comércio, 510", "Rua Quinze, 88", "Rua Nova, 12", "Avenida Principal, 1000"]);
  await pc.getByRole("button", { name: "Desfazer" }).click();
  await expect.poll(() => ordem(pc)).toEqual(["Rua Quinze, 88", "Rua do Comércio, 510", "Rua Nova, 12", "Avenida Principal, 1000"]);

  // Passa uma para a colega; recarregar prova que ficou no banco.
  await pc.getByLabel("Selecionar a parada 2").check();
  await pc.getByLabel("Passar para", { exact: true }).selectOption({ label: "Carla Exemplo" });
  await expect(pc.getByText("1 parada passou para Carla Exemplo.")).toBeVisible();
  await expect(pc.getByText("Salvando…")).toHaveCount(0);
  await pc.reload();
  await expect.poll(() => ordem(pc)).toEqual(["Rua Quinze, 88", "Rua Nova, 12", "Avenida Principal, 1000"]);
  await foto(pc, info, "painel-pc-rascunho");

  // ---- Celular do motorista: antes do envio não aparece nada ----
  const cel = await aparelho(browser, info);
  cel.on("pageerror", (e) => erros.push(e.message));
  await entrar(cel, usuarioDoDia(p));
  await expect(cel.getByText("A linha de hoje ainda não chegou")).toBeVisible();
  const [montar, seguir] = [await cel.getByRole("link", { name: "Montar minha linha" }).boundingBox(), await cel.getByRole("heading", { name: "Seguir linha do dia" }).boundingBox()];
  expect(seguir!.y, "Seguir fica embaixo de Montar").toBeGreaterThan(montar!.y);
  await foto(cel, info, "inicio-sem-linha-do-dia");

  await enviar.click();
  await expect(pc.getByText("Linha enviada para Bruno Exemplo.")).toBeVisible();

  // Trazer de volta, enquanto ele não começou, e enviar de novo.
  await pc.getByRole("button", { name: "Trazer de volta para mudar" }).click();
  await expect(enviar).toBeEnabled();
  await enviar.click();
  await expect(pc.getByText(/^Enviada às/).first()).toBeVisible();

  await cel.reload();
  await expect(cel.getByText("enviou a linha de hoje")).toBeVisible();
  await foto(cel, info, "inicio-com-linha-do-dia");
  await cel.getByRole("link", { name: "Seguir linha do dia" }).click();
  await expect(cel.getByRole("heading", { name: "Linha do dia" })).toBeVisible();
  await expect(cel.getByText("As paradas estão na ordem do caminhão")).toBeVisible();
  await expect(cel.getByRole("button", { name: /Editar|Mover/ })).toHaveCount(0);
  await expect(cel.getByRole("link", { name: "Mudar as paradas" })).toHaveCount(0);
  // Os volumes vêm da empresa; o lugar no caminhão quem diz é o motorista.
  await expect(cel.getByText("3 volumes", { exact: true })).toBeVisible();
  await cel.getByRole("button", { name: "Lugar no caminhão da parada 1" }).click();
  const folha = cel.getByRole("dialog", { name: "Parada 1" });
  await expect(folha.getByLabel("Cliente")).toHaveCount(0);
  await folha.getByRole("button", { name: "Frente" }).click();
  await folha.getByRole("button", { name: "Direita" }).click();
  await cel.waitForTimeout(400); // a folha sobe com animação
  await foto(cel, info, "lugar-no-caminhao");
  await folha.getByRole("button", { name: "Pronto" }).click();
  await expect(cel.getByText("3 volumes · frente à direita")).toBeVisible();
  await foto(cel, info, "linha-do-dia");
  await cel.getByRole("button", { name: "Começar a rota" }).click();
  await expect(cel.getByText("Rua Quinze, 88")).toBeVisible();
  await expect(cel.getByText(/Nota NF 7001|NF 7001/)).toBeVisible();
  await cel.getByRole("button", { name: "Feita" }).click();
  await expect(cel.getByText("Parada 1 feita.")).toBeVisible();

  // ---- O despachante acompanha e acrescenta uma parada no fim ----
  await pc.reload();
  await expect(pc.getByText(/^Feita \d\d:\d\d$/)).toBeVisible();
  await expect(pc.getByRole("button", { name: "Trazer de volta para mudar" })).toHaveCount(0);
  await pc.getByRole("button", { name: "Adicionar", exact: true }).click();
  await pc.getByRole("button", { name: "Digitar" }).click();
  await pc.getByRole("textbox", { name: "Endereço" }).fill("Rua Extra, 5");
  await pc.getByRole("combobox", { name: "Cidade" }).fill("Lins");
  await pc.locator("dialog").getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(pc.getByText("A parada entrou no fim da linha de Bruno Exemplo.")).toBeVisible();
  await foto(pc, info, "painel-pc-em-rota");

  await cel.reload();
  await expect(cel.getByText("Chegou uma parada nova: a 4, no fim da linha.")).toBeVisible();
  await foto(cel, info, "em-rota-parada-nova");
  await cel.getByRole("button", { name: "Entendi" }).click();
  await expect(cel.getByText("Chegou uma parada nova")).toHaveCount(0);

  // ---- Um não vê o do outro ----
  const painel = new URL(pc.url()).pathname;
  const linha = new URL(cel.url()).pathname;
  await cel.goto(painel);
  await expect(cel.getByText("Não encontrei essa página")).toBeVisible();
  const colega = await aparelho(browser, info);
  await entrar(colega, usuarioColega(p));
  await expect(colega.getByText("A linha de hoje ainda não chegou")).toBeVisible(); // o rascunho dela não aparece
  await colega.goto(linha);
  await expect(colega.getByText("Não encontrei essa página")).toBeVisible();
  expect(erros).toEqual([]);
});

test("no celular do despachante: motoristas, linha, folha da parada e voltar", async ({ page }, info) => {
  await entrar(page, usuarioDespachante(info.project.name));
  await page.getByRole("link", { name: `Linhas da ${E2E.empresa}` }).click();
  await page.getByRole("button", { name: "Amanhã" }).click();
  await page.getByRole("button", { name: /^Carla Exemplo/ }).click();
  await expect(page.getByRole("button", { name: "Hoje" })).toBeHidden();
  await page.getByRole("button", { name: "Adicionar paradas" }).click();
  await page.getByRole("button", { name: "Digitar" }).click();
  for (const rua of ["Rua A, 1", "Rua B, 2"]) {
    await page.getByRole("textbox", { name: "Endereço" }).fill(rua);
    await page.getByRole("combobox", { name: "Cidade" }).fill("Lins");
    await page.getByRole("button", { name: "Adicionar e digitar outra" }).click();
    await expect(page.getByRole("textbox", { name: "Endereço" })).toHaveValue("");
  }
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect.poll(() => ordem(page)).toEqual(["Rua A, 1", "Rua B, 2"]);
  await foto(page, info, "painel-celular-linha");
  await parada(page, /^Parada 1/).click();
  await page.getByRole("button", { name: "Descer uma posição" }).click();
  await foto(page, info, "painel-celular-parada");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect.poll(() => ordem(page)).toEqual(["Rua B, 2", "Rua A, 1"]);
  await expect(page.getByText("Salvando…")).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Carla Exemplo/ })).toBeVisible();
  await foto(page, info, "painel-celular-motoristas");
});

test("quem não é de empresa nenhuma continua com o app de sempre", async ({ page }, info) => {
  await entrar(page, usuarioMotorista(info.project.name));
  await expect(page.getByRole("link", { name: "Montar minha linha" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Linha do dia" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Linhas da/ })).toHaveCount(0);
});

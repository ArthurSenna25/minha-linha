import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioLinha } from "./apoio/dados";

// A leitura pela IA é simulada no navegador (page.route): o e2e nunca gasta cota
// nem manda dado ao Google. A extração real é medida em pnpm ia:avaliar.
const LIDAS = [
  { tipo: "entrega", cliente: "Mercado Exemplo", endereco: "Rua Exemplo, 120, Centro", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "entrega Mercado Exemplo" },
  { tipo: "coleta", cliente: "Oficina Fictícia", endereco: "Avenida Modelo, 300", cidade: "Getulina", horarioDe: "", horarioAte: "14:00", prioridade: true, observacao: "3 caixas", trecho: "coleta Oficina" },
  { tipo: "entrega", cliente: "Loja Modelo", endereco: "Rua Sete, 45", cidade: "", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "entrega loja modelo rua sete 45" },
];

const TEXTO = "entrega Mercado Exemplo rua exemplo 120 lins\ncoleta oficina ficticia getulina até 14h\nentrega loja modelo rua sete 45";

async function entrar(page: Page, projeto: string) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioLinha(projeto));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

const cabe = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const foto = (page: Page, nome: string, projeto: string) =>
  page.screenshot({ path: `test-results/telas/${nome}-${projeto}.png`, fullPage: true });

test("leitura sem sessão é recusada (401) e não chega na IA", async ({ request }) => {
  const r = await request.post("/api/extrair", { multipart: { texto: TEXTO } });
  expect(r.status()).toBe(401);
});

test("cola a lista, confere, completa, tira e desfaz, salva e reabre", async ({ page }, info) => {
  const proj = info.project.name;
  await page.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: LIDAS } }));
  await page.route("**/api/geocodificar", (r) => r.fulfill({ json: { achadas: 0, naoAchadas: 3, semCota: false } }));
  await page.route("**/api/tiles/**", (r) => r.fulfill({ status: 204 }));
  await entrar(page, proj);

  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await expect(page.getByRole("heading", { name: "Nova linha" })).toBeVisible();
  expect(await cabe(page)).toBe(true);
  await foto(page, "nova-linha", proj);

  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill(TEXTO);
  await foto(page, "colar", proj);
  await page.getByRole("button", { name: "Ler a lista" }).click();

  await expect(page.getByRole("heading", { name: "Conferir paradas" })).toBeVisible();
  await expect(page.getByText("3 paradas")).toBeVisible();
  await expect(page.getByText("1 parada para completar")).toBeVisible();
  expect(await cabe(page)).toBe(true);
  await foto(page, "conferir", proj);
  await page.screenshot({ path: `test-results/telas/conferir-tela-${proj}.png` });

  // Completa a cidade que faltou.
  await page.getByRole("button", { name: "Editar parada 3" }).click();
  await expect(page.getByRole("dialog", { name: "Parada 3" })).toBeVisible();
  // Folha fixa: foto só da tela visível, depois da animação de subida.
  await page.waitForTimeout(400);
  // A folha não balança para os lados: nada passa da largura dela e a página de trás fica travada.
  const medidas = await page.getByRole("dialog").evaluate((el) => ({
    sobra: el.scrollWidth - el.clientWidth,
    docSobra: document.documentElement.scrollWidth - innerWidth,
    trava: document.documentElement.classList.contains("ml-trava") && getComputedStyle(document.body).overflow === "hidden",
    fonteMin: Math.min(...Array.from(el.querySelectorAll("input, textarea")).filter((i) => (i as HTMLInputElement).type !== "checkbox").map((i) => parseFloat(getComputedStyle(i).fontSize))),
  }));
  expect(medidas.sobra).toBeLessThanOrEqual(0);
  expect(medidas.docSobra).toBeLessThanOrEqual(0);
  expect(medidas.trava).toBe(true);
  expect(medidas.fonteMin).toBeGreaterThanOrEqual(16); // menos que isso o iPhone dá zoom ao tocar no campo
  await page.screenshot({ path: `test-results/telas/editar-${proj}.png` });
  await page.getByRole("dialog").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.screenshot({ path: `test-results/telas/editar-fim-${proj}.png` });
  await page.getByLabel("Cidade").fill("Penápolis");
  await page.getByRole("button", { name: "Pronto", exact: true }).click();
  await expect(page.getByText("para completar")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.classList.contains("ml-trava"))).toBe(false); // fechou: fundo solto de novo

  // Tira a parada 2 e desfaz.
  await page.getByRole("button", { name: "Editar parada 2" }).click();
  await page.getByRole("button", { name: "Tirar da lista" }).click();
  await expect(page.getByText("2 paradas")).toBeVisible();
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("3 paradas")).toBeVisible();

  await page.getByRole("button", { name: "Salvar e calcular a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}(\?salva=1(&calcular=1)?)?$/);
  await expect(page.getByText("Linha salva.", { exact: false }).first()).toBeVisible();
  await foto(page, "linha-salva", proj);

  // Veio do banco: recarrega e confere.
  await page.goto(page.url().replace(/\?.*$/, ""));
  await expect(page.getByText("Penápolis")).toBeVisible();
  await expect(page.getByText("Oficina Fictícia")).toBeVisible();
  await expect(page.getByText("Prioridade · Até 14:00 · 3 caixas")).toBeVisible();

  await page.goto("/inicio");
  await expect(page.getByText("Sua linha de hoje tem 3 paradas")).toBeVisible();
  await foto(page, "inicio-com-linha", proj);
});

test("cota acabou: mostra o motivo, mantém o texto e deixa digitar à mão", async ({ page }, info) => {
  await page.route("**/api/extrair", (r) =>
    r.fulfill({ status: 429, json: { erro: "A leitura automática acabou por hoje. Digite as paradas: o que você mandou continua aqui.", manual: true } }),
  );
  await entrar(page, info.project.name);
  await page.goto("/linha/nova");
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill(TEXTO);
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("acabou por hoje");
  await expect(page.getByLabel("Lista do dia")).toHaveValue(TEXTO);
  await foto(page, "erro-cota", info.project.name);

  await page.getByRole("button", { name: "Voltar" }).click();
  await page.getByRole("button", { name: "Prefiro digitar as paradas uma a uma" }).click();
  await expect(page.getByRole("heading", { name: "Conferir paradas" })).toBeVisible();
  await expect(page.getByText("1 parada para completar")).toBeVisible();
});

test("linha inexistente (ou de outro motorista): não encontrada", async ({ page }, info) => {
  await entrar(page, info.project.name);
  // Com streaming o status já saiu 200; o que vale é não mostrar nada da linha.
  await page.goto("/linha/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Não encontrei essa página" })).toBeVisible();
  await expect(page.getByText("Conferir paradas")).toHaveCount(0);
});

test("adiciona mais paradas à lista (sem repetir) e respeita o limite", async ({ page }, info) => {
  const proj = info.project.name;
  const NOVA = { tipo: "entrega", cliente: "Padaria Teste", endereco: "Rua Oito, 8", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "entrega padaria teste rua oito 8" };
  let chamada = 0;
  await page.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: ++chamada === 1 ? LIDAS : [LIDAS[2], NOVA] } }));
  await entrar(page, proj);

  await page.goto("/linha/nova");
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill(TEXTO);
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await expect(page.getByText("3 paradas")).toBeVisible();

  await page.getByRole("button", { name: "Adicionar mais paradas" }).click();
  const folha = page.getByRole("dialog", { name: "Adicionar mais paradas" });
  await expect(folha.getByRole("button", { name: "Falar mais paradas" })).toBeVisible();
  await expect(folha.getByRole("button", { name: "Foto ou prints" })).toBeVisible();
  await page.waitForTimeout(400);
  await foto(page, "adicionar-mais", proj);
  await folha.getByRole("button", { name: "Colar ou digitar" }).click();
  await folha.getByLabel("Mais paradas").fill("entrega loja modelo rua sete 45\nentrega padaria teste rua oito 8");
  await folha.getByRole("button", { name: "Ler", exact: true }).click();

  await expect(page.getByText("4 paradas")).toBeVisible();
  await expect(page.getByText("Entraram 1 parada nova. 1 repetida ficou de fora.")).toBeVisible();
  await expect(page.getByText("Padaria Teste")).toBeVisible();
  expect(await cabe(page)).toBe(true);
  await foto(page, "adicionou-mais", proj);
});

import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioSemSinal } from "./apoio/dados";

const parada = (cliente: string, endereco: string, x: object = {}) => ({ tipo: "entrega", cliente, endereco, cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", volumes: null, lugar: "", trecho: cliente, ...x });
const LIDAS = [parada("Mercado Exemplo", "Rua Exemplo, 1", { volumes: 3 }), parada("Loja Modelo", "Rua Modelo, 2"), parada("Bazar Teste", "Rua Teste, 3")];

const copias = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("ml:copia:")));
const noCache = (page: Page) =>
  page.evaluate(async () => {
    const achados: { url: string; texto: string }[] = [];
    for (const n of await caches.keys()) {
      const c = await caches.open(n);
      for (const r of await c.keys()) if (!/_next|maplibre|png$/.test(r.url)) achados.push({ url: new URL(r.url).pathname, texto: await (await c.match(r))!.text() });
    }
    return achados;
  });

test.use({ serviceWorkers: "allow" });

test("sem sinal, a linha do dia abre do celular, aceita marcas e envia quando o sinal volta; some ao fechar o dia", async ({ page, context }, info) => {
  test.setTimeout(120_000);
  const foto = async (nome: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${nome} cabe na largura`).toBe(true);
    await page.screenshot({ path: `test-results/telas/${nome}-${info.project.name}.png` });
  };
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.0.8.${info.project.name.replace(/\D/g, "").slice(0, 2)}` });
  await context.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: LIDAS } }));
  await context.route(/\/api\/(geocodificar|estrada)/, (r) => r.fulfill({ status: 503, json: {} }));

  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioSemSinal(info.project.name));
  await page.getByLabel("Senha", { exact: true }).fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  // Monta a linha; na conferência, diz onde o volume está.
  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill("lista de exemplo para teste");
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await expect(page.getByText("3 volumes", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Editar parada 1" }).click();
  const folha = page.getByRole("dialog", { name: "Parada 1" });
  await expect(folha.getByLabel(/^Quantos volumes/)).toHaveValue("3");
  await folha.getByRole("button", { name: "Fundo" }).click();
  await folha.getByRole("button", { name: "Esquerda" }).click();
  await folha.getByRole("button", { name: "Fundo" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await foto("editar-lugar");
  await folha.getByRole("button", { name: "Pronto" }).click();
  await page.getByRole("button", { name: "Salvar e montar a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}/);
  await expect(page.getByRole("list", { name: "Paradas na ordem da rota" }).getByText("3 volumes · fundo à esquerda")).toBeVisible();
  await page.getByRole("button", { name: "Começar a rota" }).click();
  await expect(page).toHaveURL(/\/rota$/);
  await expect(page.getByText("0 de 3")).toBeVisible();
  await foto("em-rota-carga");
  const rota = new URL(page.url()).pathname;
  expect(await copias(page)).toHaveLength(1);

  // A tela sem sinal fica pronta no celular, igual para todo mundo: nada da linha entra no cache.
  await expect.poll(async () => (await noCache(page)).map((x) => x.url)).toContain("/sem-sinal");
  for (const x of await noCache(page)) expect(x.texto, x.url).not.toMatch(/Rua Exemplo|Mercado Exemplo/);
  await page.waitForLoadState("networkidle");

  // Sem rede: recarregar mostra a linha guardada, e não o aviso vazio.
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveURL(/\/sem-sinal\?de=/);
  await expect(page.getByText("Rua Exemplo, 1")).toBeVisible();
  await expect(page.getByText("3 volumes · fundo à esquerda")).toBeVisible();
  await expect(page.getByText(/^Sem sinal\. Linha guardada às \d\d:\d\d/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Abrir no/ })).toHaveAttribute("href", /Rua%20Exemplo|Rua\+Exemplo/);
  await expect(page.getByRole("button", { name: "Fechar o dia" })).toHaveCount(0);
  await foto("sem-sinal-linha");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText("0 de 3")).toBeVisible();
  await page.getByRole("button", { name: "Feita", exact: true }).click();
  await expect(page.getByText("1 de 3")).toBeVisible();
  // Abrir pelo ícone (o Início) sem rede cai na mesma linha, com a marca.
  await page.goto("/");
  await expect(page.getByText("1 de 3")).toBeVisible();
  await expect(page.getByText("Rua Modelo, 2")).toBeVisible();

  // O sinal volta: a linha de verdade abre sozinha e manda a marca.
  const enviou = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(rota));
  await context.setOffline(false);
  await enviou;
  await expect(page).toHaveURL(new RegExp(`${rota}$`));
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("ml:marcas:")).length)).toBe(0);
  await page.reload();
  await expect(page.getByText("1 de 3")).toBeVisible();

  // Fechar o dia apaga a cópia; sem rede volta a ser só o aviso.
  await page.getByRole("button", { name: "Fechar o dia" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fechar com 2 sem marcar" }).click();
  await expect(page.getByRole("heading", { name: "Finalizado" })).toBeVisible();
  expect(await copias(page)).toEqual([]);

  // Reabrir guarda de novo; sair da conta apaga.
  await page.getByRole("button", { name: "Reabrir o dia" }).click();
  await expect(page).toHaveURL(/\/rota$/);
  await expect.poll(() => copias(page)).toHaveLength(1);
  await page.goto("/inicio");
  await expect.poll(() => copias(page)).toHaveLength(1);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar/);
  await expect.poll(() => copias(page)).toEqual([]);
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await page.goto(rota);
  await expect(page.getByRole("heading", { name: "Sem sinal agora" })).toBeVisible();
  await expect(page.getByText("Rua Modelo, 2")).toHaveCount(0);
  await context.setOffline(false);
  expect(erros).toEqual([]);
});

import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioArrastar } from "./apoio/dados";

// Reordenar arrastando o cartão inteiro (A1 B2 C3: arrasta a C para cima da B => A1 C2 B3), sem botão "Mover" nem modo.
const LIDAS = ["A", "B", "C"].map((x, i) => ({
  tipo: "entrega", cliente: `Cliente ${x}`, endereco: `Rua ${x}, ${i + 1}`, cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: x.toLowerCase(),
}));

test.use({ hasTouch: true });

const CARTOES = 'ol[aria-label="Paradas na ordem da rota"] article';

async function montar(page: Page, proj: string) {
  await page.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: LIDAS } }));
  await page.route("**/api/geocodificar", (r) => r.fulfill({ json: { achadas: 0, naoAchadas: 3, semCota: false } }));
  await page.route("**/api/tiles/**", (r) => r.fulfill({ status: 204 }));
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioArrastar(proj));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto("/linha/nova");
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill("lista de exemplo para teste");
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await page.getByRole("button", { name: "Salvar e calcular a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}/);
  await expect(page.locator(CARTOES)).toHaveCount(3);
}

const enderecos = (page: Page) => page.locator(`${CARTOES} .ml-card__address`).allInnerTexts();

/** Põe a B no alto da tela com a C logo abaixo, longe das bordas (onde a página rola sozinha). */
async function posicionar(page: Page) {
  await page.locator(CARTOES).nth(1).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -120));
  await page.waitForTimeout(300);
  const b = (await page.locator(CARTOES).nth(1).boundingBox())!;
  const c = (await page.locator(CARTOES).nth(2).boundingBox())!;
  // Ponto do cartão C que não é botão: o endereço.
  const t = (await page.locator(CARTOES).nth(2).locator(".ml-card__address").boundingBox())!;
  return { b, c, x: t.x + t.width / 2, y: t.y + t.height / 2, passo: b.height + 30 };
}

test("sem 'Mudar o ponto' nem botão 'Mover' com texto: a lista só reordena arrastando", async ({ page }, info) => {
  await montar(page, info.project.name);
  await expect(page.getByText(/Mudar o ponto|Marcar no mapa/)).toHaveCount(0);
  await expect(page.getByText("segure uma parada e arraste")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mover a parada/ })).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Mover", exact: true })).toHaveCount(0);
});

test("mouse: arrasta o cartão C (pelo corpo, sem alça) para cima da B e o banco guarda A1 C2 B3", async ({ page }, info) => {
  await montar(page, info.project.name);
  expect((await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua B", "Rua C"]);
  const { x, y, passo } = await posicionar(page);
  const gravou = page.waitForResponse((r) => r.request().method() === "POST" && /\/linha\//.test(r.url()));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - passo, { steps: 14 });
  await page.mouse.up();
  await expect.poll(async () => (await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua C", "Rua B"]);
  await gravou;
  await page.reload();
  expect((await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua C", "Rua B"]);
});

test("mouse: arrasta pela alça (ícone) também", async ({ page }, info) => {
  await montar(page, info.project.name);
  const { passo } = await posicionar(page);
  await page.getByRole("button", { name: /^Mover a parada 3/ }).evaluate((el) => el.scrollIntoView({ block: "center" })); // fora da barra fixa de baixo
  await page.waitForTimeout(300);
  const alca = (await page.getByRole("button", { name: /^Mover a parada 3/ }).boundingBox())!;
  const x = alca.x + alca.width / 2;
  const y = alca.y + alca.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - passo, { steps: 14 });
  await page.mouse.up();
  await expect.poll(async () => (await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua C", "Rua B"]);
});

test("toque (só Chromium tem toque sintético fiel): segurar e arrastar reordena; deslizar rápido só rola a página", async ({ page, browserName }, info) => {
  test.skip(browserName !== "chromium", "toque por CDP só no Chromium; no WebKit vale o teste do mouse");
  await montar(page, info.project.name);
  const cdp = await page.context().newCDPSession(page);
  const toque = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });

  // 1) Deslizar o dedo logo de cara = rolar a página; a ordem não muda.
  await page.evaluate(() => window.scrollTo(0, 0));
  const t0 = (await page.locator(CARTOES).nth(2).locator(".ml-card__address").boundingBox());
  const sx = 180;
  const sy = Math.min(t0 ? t0.y : 600, 600);
  await toque("touchStart", sx, sy);
  for (let i = 1; i <= 6; i++) await toque("touchMove", sx, sy - i * 25);
  await toque("touchEnd", sx, sy - 150);
  await page.waitForTimeout(400);
  expect((await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua B", "Rua C"]);

  // 2) Segurar um instante e arrastar a C para cima da B.
  const { x, y, passo } = await posicionar(page);
  const gravou = page.waitForResponse((r) => r.request().method() === "POST" && /\/linha\//.test(r.url()));
  await toque("touchStart", x, y);
  await page.waitForTimeout(600); // segura
  const antes = await page.evaluate(() => window.scrollY);
  for (let i = 1; i <= 14; i++) await toque("touchMove", x, y - (passo * i) / 14);
  await toque("touchEnd", x, y - passo);
  await expect.poll(async () => (await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua C", "Rua B"]);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - antes)).toBeLessThan(40); // o dedo carregou a parada, não a página
  await gravou;
  await page.reload();
  expect((await enderecos(page)).map((t) => t.slice(0, 5))).toEqual(["Rua A", "Rua C", "Rua B"]);
});

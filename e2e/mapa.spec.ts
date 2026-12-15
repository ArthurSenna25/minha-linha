import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioMapa } from "./apoio/dados";

// Geoapify e IA ficam simulados no navegador: o e2e nunca gasta crédito nem cota.
const LIDAS = [
  { tipo: "entrega", cliente: "Mercado Exemplo", endereco: "Rua Exemplo, 120", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "a" },
  { tipo: "coleta", cliente: "Oficina Fictícia", endereco: "Avenida Modelo, 300", cidade: "Getulina", horarioDe: "", horarioAte: "14:00", prioridade: true, observacao: "", trecho: "b" },
];

async function entrar(page: Page, projeto: string) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioMapa(projeto));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

async function criarLinha(page: Page) {
  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill("lista de exemplo");
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await page.getByRole("button", { name: "Salvar e calcular a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}(\?salva=1(&calcular=1)?)?$/);
}

const foto = (page: Page, nome: string, proj: string) => page.screenshot({ path: `test-results/telas/${nome}-${proj}.png`, fullPage: true });

test("sem sessão: busca, ponto e tiles são recusados (401)", async ({ request }) => {
  const id = "00000000-0000-4000-8000-000000000000";
  expect((await request.post("/api/geocodificar", { data: { linhaId: id } })).status()).toBe(401);
  expect((await request.post("/api/ponto", { data: { paradaId: id, lat: 0, lng: 0 } })).status()).toBe(401);
  expect((await request.get("/api/tiles/10/1/1")).status()).toBe(401);
});

test("endereço sem ponto aparece em dúvida; ponto confirmado grava e sobrevive ao recarregar", async ({ page }, info) => {
  const proj = info.project.name;
  await page.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: LIDAS } }));
  await page.route("**/api/geocodificar", (r) => r.fulfill({ json: { achadas: 0, naoAchadas: 2, semCota: false } }));
  await page.route("**/api/tiles/**", (r) => r.fulfill({ status: 204 }));
  await entrar(page, proj);
  await criarLinha(page);

  await expect(page.getByText("0 no mapa")).toBeVisible();
  await expect(page.getByText("Confirmar · sem ponto no mapa").first()).toBeVisible();
  await expect(page.getByText("Powered by Geoapify")).toBeVisible();
  await foto(page, "linha-sem-pontos", proj);

  // Não há "marcar no mapa" na tela: endereço sem ponto se corrige em "Editar" (e é achado de novo).
  await expect(page.getByRole("button", { name: /Marcar no mapa|Mudar o ponto/ })).toHaveCount(0);
  await expect(page.locator("[data-alca]").first()).toBeVisible();
  const [primeira] = await page.locator("[data-alca]").evaluateAll((els) => els.map((e) => e.getAttribute("data-alca")));
  const r = await page.request.post("/api/ponto", { data: { paradaId: primeira, lat: -21.6783, lng: -49.7425 } });
  expect(r.status()).toBe(200);
  await page.reload();
  await expect(page.getByRole("button", { name: /Parada 1: Rua Exemplo/ })).toBeVisible();
  await foto(page, "linha-com-ponto", proj);

  await page.reload();
  await expect(page.getByText("1 no mapa")).toBeVisible();
});

test("ajustes: escolhe o Google Maps e usa a posição do celular como base", async ({ page, context }, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -21.6783, longitude: -49.7425 });
  await entrar(page, info.project.name);
  await page.getByRole("link", { name: /Ajustes/ }).click();
  await page.getByLabel("Google Maps").check();
  await page.getByRole("button", { name: "Usar onde estou agora" }).click();
  await expect(page.getByText("Achei. Toque em Salvar.")).toBeVisible();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Pronto: sua base é onde você está agora.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Google Maps")).toBeChecked();
  await expect(page.getByText("Agora: Posição do celular")).toBeVisible();
  await foto(page, "ajustes", info.project.name);
});

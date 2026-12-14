import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioRota } from "./apoio/dados";

// Geoapify e IA simulados no navegador; o banco é o PGlite do e2e.
const LIDAS = [
  { tipo: "entrega", cliente: "Cliente A", endereco: "Rua A, 1", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "a" },
  { tipo: "coleta", cliente: "Cliente B", endereco: "Rua B, 2", cidade: "Lins", horarioDe: "", horarioAte: "09:00", prioridade: false, observacao: "", trecho: "b" },
  { tipo: "entrega", cliente: "Cliente C", endereco: "Rua C, 3", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "c" },
];

const foto = (page: Page, nome: string, proj: string) => page.screenshot({ path: `test-results/telas/${nome}-${proj}.png`, fullPage: true });

test("monta a rota: marca os pontos, vê a previsão, muda a ordem e pede a melhor", async ({ page, context }, info) => {
  const proj = info.project.name;
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -21.6783, longitude: -49.7425 });
  await page.route("**/api/extrair", (r) => r.fulfill({ json: { paradas: LIDAS } }));
  await page.route("**/api/geocodificar", (r) => r.fulfill({ json: { achadas: 0, naoAchadas: 3, semCota: false } }));
  await page.route("**/api/tiles/**", (r) => r.fulfill({ status: 204 }));

  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioRota(proj));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  // Base = onde o celular está.
  await page.goto("/ajustes");
  await page.getByRole("button", { name: "Usar onde estou agora" }).click();
  await expect(page.getByText("Achei. Toque em Salvar.")).toBeVisible();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Pronto: sua base é onde você está agora.")).toBeVisible();

  await page.goto("/inicio");
  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Colar ou digitar" }).click();
  await page.getByLabel("Lista do dia").fill("lista de exemplo para teste");
  await page.getByRole("button", { name: "Ler a lista" }).click();
  await page.getByRole("button", { name: "Salvar minha linha" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}\?salva=1$/);

  // Marca os 3 pontos: o da coleta com limite 09:00 fica o mais longe.
  const mapa = page.getByRole("application", { name: "Mapa da linha" });
  const deslocamentos = [-100, 0, 100];
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Marcar no mapa" }).first().click();
    await page.waitForTimeout(800);
    const c = (await mapa.boundingBox())!;
    await page.mouse.click(c.x + c.width / 2 + deslocamentos[i], c.y + c.height / 2);
    await expect(page.getByText(`${i + 1} no mapa`)).toBeVisible();
  }

  await expect(page.getByText(/Previsão:/)).toBeVisible();
  await expect(page.getByText(/Chega ~/).first()).toBeVisible();
  await foto(page, "rota-com-previsao", proj);

  // Subir/descer troca a ordem e o banco guarda.
  const primeiro = () => page.locator("ol article").first().locator(".ml-card__address");
  await expect(primeiro()).toHaveText("Rua A, 1");
  // A tela muda na hora; o banco confirma em seguida (server action = POST na própria página).
  const gravou = page.waitForResponse((r) => r.request().method() === "POST" && /\/linha\//.test(r.url()));
  await page.getByRole("button", { name: "Descer" }).first().click();
  await expect(primeiro()).toHaveText("Rua B, 2");
  await gravou;
  await page.reload();
  await expect(primeiro()).toHaveText("Rua B, 2");

  // Melhor ordem responde e mantém as 3 paradas.
  await page.getByRole("button", { name: "Melhor ordem" }).click();
  await expect(page.getByText(/Pronto: de|A ordem já estava boa/)).toBeVisible();
  await expect(page.locator("ol article")).toHaveCount(3);
  await foto(page, "rota-melhor-ordem", proj);
});

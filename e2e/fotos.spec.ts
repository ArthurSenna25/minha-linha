import { expect, test } from "@playwright/test";
import { E2E, usuarioFotos } from "./apoio/dados";

// A leitura pela IA é simulada (page.route): nenhuma cota é gasta. O que se testa aqui é o
// jeito de ler VÁRIAS fotos: uma por vez, repetir o que falha, juntar e tirar cartões repetidos.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");
const parada = (cliente: string, endereco: string) => ({ tipo: "entrega", cliente, endereco, cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: cliente });

test("várias fotos: tenta de novo sozinho, uma falha não perde as outras, repetidas entram uma vez", async ({ page }, info) => {
  test.setTimeout(60_000);
  const proj = info.project.name;
  let chamadas = 0;
  await page.route("**/api/extrair", async (r) => {
    chamadas++;
    if (chamadas === 1) return r.fulfill({ status: 503, json: { erro: "O servidor está ocupado agora. Tente de novo em instantes." } });
    if (chamadas === 2) return r.fulfill({ json: { paradas: [parada("Cliente A", "Rua A, 1"), parada("Cliente B", "Rua B, 2")] } });
    if (chamadas === 3) return r.fulfill({ json: { paradas: [parada("Cliente B", "Rua B, 2"), parada("Cliente C", "Rua C, 3")] } });
    return r.fulfill({ status: 502, json: { erro: "Não consegui ler a lista agora. Tente de novo ou digite as paradas." } });
  });
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioFotos(proj));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Foto do papel" }).click();
  await page.locator('input[type="file"][multiple]').setInputFiles([1, 2, 3].map((n) => ({ name: `print-${n}.png`, mimeType: "image/png", buffer: PNG })));
  await expect(page.getByRole("list", { name: "Fotos escolhidas" }).locator("li")).toHaveCount(3);

  await page.getByRole("button", { name: "Ler as 3 fotos" }).click();
  // A 3ª falha nas 3 tentativas; as duas primeiras ficam lidas.
  await expect(page.getByText("Li 2 de 3 fotos.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Foto 3:/)).toBeVisible();
  await page.screenshot({ path: `test-results/telas/fotos-falha-${proj}.png`, fullPage: true });

  await page.getByRole("button", { name: /Continuar com o que li/ }).click();
  await expect(page.getByRole("heading", { name: "Conferir paradas" })).toBeVisible();
  await expect(page.getByText("3 paradas")).toBeVisible(); // A, B, C: o B repetido entrou uma vez
});

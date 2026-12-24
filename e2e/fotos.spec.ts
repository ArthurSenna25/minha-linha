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

  // A ordem das fotos é a ordem das paradas: dá para passar uma foto para antes.
  const miniaturas = () => page.getByRole("list", { name: "Fotos escolhidas" }).locator("img").evaluateAll((els) => els.map((e) => e.getAttribute("src")));
  const [a, b, c] = await miniaturas();
  await page.getByRole("button", { name: "Passar a foto 2 para antes" }).click();
  expect(await miniaturas()).toEqual([b, a, c]);

  await page.getByRole("button", { name: "Ler as 3 fotos" }).click();
  // A 3ª falha nas 3 tentativas; as duas primeiras ficam lidas.
  await expect(page.getByText("Li 2 de 3 fotos.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Foto 3:/)).toBeVisible();
  await page.screenshot({ path: `test-results/telas/fotos-falha-${proj}.png`, fullPage: true });

  await page.getByRole("button", { name: /Continuar com o que li/ }).click();
  await expect(page.getByRole("heading", { name: "Conferir paradas" })).toBeVisible();
  await expect(page.getByText("3 paradas")).toBeVisible(); // A, B, C: o B repetido entrou uma vez
});

test("microfone bloqueado: explica como liberar e oferece o gravador do celular; o arquivo gravado é lido", async ({ page }, info) => {
  const proj = info.project.name;
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("negado", "NotAllowedError"));
  });
  let recebeu = "";
  await page.route("**/api/extrair", async (r) => {
    recebeu = r.request().headers()["content-type"] ?? "";
    await r.fulfill({ json: { paradas: [parada("Cliente A", "Rua A, 1")] } });
  });
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuarioFotos(proj));
  await page.getByLabel("Senha").fill(E2E.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole("link", { name: "Montar minha linha" }).click();
  await page.getByRole("button", { name: "Falar a lista" }).click();
  await page.getByRole("button", { name: "Começar a gravar" }).click();
  // Chromium recusa no getUserMedia (bloqueado); o WebKit de teste nem tem microfone: nos dois a saída é o gravador do celular.
  await expect(page.getByText(/O microfone está bloqueado|Aqui dentro não dá para usar o microfone/)).toBeVisible();
  await page.screenshot({ path: `test-results/telas/microfone-bloqueado-${proj}.png`, fullPage: true });

  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles({ name: "gravacao.m4a", mimeType: "audio/mp4", buffer: Buffer.alloc(3000, 1) });
  await expect(page.getByRole("heading", { name: "Conferir paradas" })).toBeVisible();
  expect(recebeu).toContain("multipart/form-data");
});

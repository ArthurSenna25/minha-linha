import { expect, test, type Page } from "@playwright/test";
import { E2E, usuarioRota } from "./apoio/dados";

// Geoapify e IA simulados no navegador; o banco é o PGlite do e2e.
const LIDAS = [
  { tipo: "entrega", cliente: "Cliente A", endereco: "Rua A, 1", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "a" },
  { tipo: "coleta", cliente: "Cliente B", endereco: "Rua B, 2", cidade: "Lins", horarioDe: "", horarioAte: "09:00", prioridade: false, observacao: "", trecho: "b" },
  { tipo: "entrega", cliente: "Cliente C", endereco: "Rua C, 3", cidade: "Lins", horarioDe: "", horarioAte: "", prioridade: false, observacao: "", trecho: "c" },
];

const foto = (page: Page, nome: string, proj: string) => page.screenshot({ path: `test-results/telas/${nome}-${proj}.png`, fullPage: !nome.startsWith("em-rota") });

test("monta a rota: marca os pontos, vê a previsão, muda a ordem e pede a melhor", async ({ page, context }, info) => {
  test.setTimeout(90_000); // fluxo longo: monta a rota inteira e anda por ela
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
  await page.getByRole("button", { name: "Salvar e calcular a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}(\?salva=1(&calcular=1)?)?$/);

  // Dá um ponto a cada parada (sem Geoapify de verdade): A perto da saída, B e C em fila a leste (a ordem A, B, C já é a melhor; a conta automática não mexe nela).
  await expect(page.locator("[data-alca]")).toHaveCount(3);
  const ids = await page.locator("[data-alca]").evaluateAll((els) => els.map((e) => e.getAttribute("data-alca")));
  expect(ids).toHaveLength(3);
  const lngs = [0, 0.01, 0.02];
  for (let i = 0; i < 3; i++) {
    const r = await page.request.post("/api/ponto", { data: { paradaId: ids[i], lat: -21.6783, lng: -49.7425 + lngs[i] } });
    expect(r.status()).toBe(200);
  }
  // Endereço limpo (sem ?calcular=1): senão cada recarga manda calcular e refaz a ordem que o teste mexeu.
  await page.goto(new URL(page.url()).pathname);
  await expect(page.getByText("3 no mapa")).toBeVisible();

  await expect(page.getByText(/Previsão:/)).toBeVisible();
  await expect(page.getByText(/Chega ~/).first()).toBeVisible();
  await foto(page, "rota-com-previsao", proj);

  // Setas na alça de "Mover" trocam a ordem e o banco guarda.
  const primeiro = () => page.locator("ol article").first().locator(".ml-card__address");
  await expect(primeiro()).toHaveText("Rua A, 1");
  // A tela muda na hora; o banco confirma em seguida (server action = POST na própria página).
  const gravou = page.waitForResponse((r) => r.request().method() === "POST" && /\/linha\//.test(r.url()));
  await page.getByRole("button", { name: /^Mover a parada 1/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(primeiro()).toHaveText("Rua B, 2");
  await gravou;
  await page.reload();
  await expect(primeiro()).toHaveText("Rua B, 2");

  // Arrastar a alça: leva a primeira parada uma posição para baixo e o banco guarda.
  const alca = page.getByRole("button", { name: /^Mover a parada 1/ });
  const card1 = page.locator("ol article").first();
  // Espera a página assentar (o mapa e a previsão mudam a altura) com a alça dentro da tela.
  await expect(async () => {
    await card1.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const x = (await alca.boundingBox())!;
    await page.waitForTimeout(150);
    const y = (await alca.boundingBox())!;
    expect(y.y).toBe(x.y);
    expect(y.y + y.height).toBeLessThan(page.viewportSize()!.height - 20);
  }).toPass();
  await page.waitForTimeout(500); // acabou de recarregar: deixa a página ligar os toques antes de arrastar
  const [a, c1] = [(await alca.boundingBox())!, (await card1.boundingBox())!];
  const gravouArrasto = page.waitForResponse((r) => r.request().method() === "POST" && /\/linha\//.test(r.url()));
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + c1.height + 30, { steps: 12 });
  await page.mouse.up();
  await expect(primeiro()).toHaveText("Rua A, 1");
  await gravouArrasto;
  await page.reload();
  await expect(primeiro()).toHaveText("Rua A, 1");

  // Mapa em tela cheia abre e fecha.
  await page.getByRole("button", { name: "Tela cheia" }).click();
  const cheio = page.getByRole("dialog", { name: "Mapa em tela cheia" });
  await expect(cheio).toBeVisible();
  await foto(page, "mapa-tela-cheia", proj);
  await cheio.getByRole("button", { name: "Fechar o mapa" }).click();
  await expect(cheio).toHaveCount(0);

  // Corrigir uma parada na própria tela da linha.
  await page.waitForTimeout(500); // o mapa em tela cheia acabou de fechar: deixa a página assentar antes de clicar
  await page.getByRole("button", { name: "Editar parada 1" }).click();
  const folha = page.getByRole("dialog", { name: "Parada 1" });
  await folha.getByLabel("Cliente").fill("Cliente Corrigido");
  await folha.getByRole("button", { name: /^Pronto/ }).click();
  await expect(page.getByText("Cliente Corrigido")).toBeVisible();

  // Calcular rota (um botão só) responde e mantém as 3 paradas; a saída aparece na tela.
  await expect(page.getByText("Saio de")).toBeVisible();
  await page.getByRole("button", { name: /^Calcular (rota|de novo)/ }).click(); // a conta automática pode já ter rodado
  await expect(page.getByText(/Pronto: de|Pronto: a ordem já estava boa/)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("ol article")).toHaveCount(3);
  await foto(page, "rota-melhor-ordem", proj);

  // ---- Em rota (tela C) ----
  await page.getByRole("button", { name: "Começar a rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}\/rota$/);
  await expect(page.getByText("0 de 3")).toBeVisible();
  await expect(page.getByText("Próxima parada")).toBeVisible();
  await expect(page.getByRole("link", { name: /Abrir no Waze/ })).toHaveAttribute("href", /^https:\/\/waze\.com\/ul\?ll=-?\d+\.\d+,-?\d+\.\d+&navigate=yes$/);
  await foto(page, "em-rota", proj);
  const atual = () => page.locator(".ml-card__address").first();
  // "Pular, faço depois" manda a parada para o fim e dá para desfazer; "Ir agora" adianta uma das próximas.
  const antesAtual = await atual().innerText();
  await page.getByRole("button", { name: "Pular, faço depois" }).click();
  await expect(page.getByText(/foi para o fim da lista/)).toBeVisible();
  await expect(atual()).not.toHaveText(antesAtual);
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(atual()).toHaveText(antesAtual);
  const irAgora = page.getByRole("button", { name: /^Ir agora na parada/ }).first();
  await expect(irAgora).toBeVisible();
  await irAgora.click();
  await expect(page.getByText(/^Agora: /)).toBeVisible();
  await expect(atual()).not.toHaveText(antesAtual);
  await foto(page, "em-rota-ir-agora", proj);
  await page.getByRole("link", { name: "Exibir rota" }).click();
  await expect(page).toHaveURL(/\/linha\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: /^Mover a parada/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Continuar a rota" }).click();
  await expect(page).toHaveURL(/\/rota$/);
  await expect(page.getByText("0 de 3")).toBeVisible();

  const primeiraParada = await atual().innerText();

  // Feito avança e dá 8 s para desfazer; desfazer volta para a mesma parada.
  await page.getByRole("button", { name: "Feita", exact: true }).click();
  await expect(page.getByText("1 de 3")).toBeVisible();
  // O aviso de desfazer dura 8 s: clica logo (a foto da tela vem depois, de outra marca).
  await page.getByRole("button", { name: "Desfazer" }).first().click();
  await expect(page.getByText("0 de 3")).toBeVisible();
  await expect(atual()).toHaveText(primeiraParada);

  // Espera as gravações anteriores terminarem: cortar o sinal no meio delas deixa a tela esperando.
  await page.waitForLoadState("networkidle");
  // O Next ainda pode estar atualizando a tela ao fundo; se o sinal cai nesse instante ele recarrega a página (sem service worker, vira a tela de "sem internet").
  await page.waitForTimeout(2500);

  // Sem sinal: a marca fica guardada, a tela avança, e ao voltar o sinal vai para o banco.
  await context.setOffline(true);
  // Deixa o navegador assentar o "sem sinal" antes do clique (clicar no mesmo instante trava o teste, não o app).
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await page.getByRole("button", { name: "Feita", exact: true }).click({ noWaitAfter: true }) /* a ação pendente sem sinal não pode segurar o clique */;
  await expect(page.getByText("1 de 3")).toBeVisible();
  await expect(page.getByText(/Sem sinal/)).toBeVisible();
  await foto(page, "em-rota-sem-sinal", proj);
  const confirmou = page.waitForResponse((r) => r.request().method() === "POST" && /\/rota/.test(r.url()));
  await context.setOffline(false);
  await confirmou;
  await expect(page.getByText(/Sem sinal/)).toHaveCount(0);

  // Recarregar retoma na parada atual (vem do banco).
  await page.reload();
  await expect(page.getByText("1 de 3")).toBeVisible();

  // "Não feita" pede o motivo.
  // Logo depois de recarregar a tela pode ainda estar acordando: tenta de novo até a folha abrir.
  await expect(async () => {
    await page.getByRole("button", { name: "Não feita" }).click();
    await expect(page.getByRole("dialog", { name: "Por que não foi feita?" })).toBeVisible({ timeout: 1500 });
  }).toPass();
  await foto(page, "em-rota-motivo", proj);
  await page.getByRole("button", { name: "Fechado" }).click();
  await expect(page.getByText("2 de 3")).toBeVisible();

  await page.getByRole("button", { name: "Feita", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Linha concluída" })).toBeVisible();
  await expect(page.getByText("Fechado")).toBeVisible();
  await foto(page, "em-rota-concluida", proj);

  // A lista mostra o que foi feito e o que não foi (com o motivo).
  await page.getByRole("link", { name: "Exibir rota" }).click();
  await expect(page.locator("ol .ml-tag--feita")).toHaveCount(2);
  await expect(page.locator("ol .ml-tag--naodeu")).toHaveText(/Não feita · Fechado/);
  await foto(page, "linha-com-feitas", proj);

  // Fechar o dia: mostra o resumo e só fecha quando confirma; o dia vira "Finalizado" (consulta) e entra no histórico.
  await page.getByRole("button", { name: "Continuar a rota" }).click();
  await expect(page).toHaveURL(/\/rota$/);
  await page.getByRole("button", { name: "Fechar o dia" }).first().click();
  const folhaFechar = page.getByRole("dialog", { name: "Fechar o dia" });
  await expect(folhaFechar.getByText("2 feitas · 1 não feita · 0 pendentes")).toBeVisible();
  await expect(folhaFechar.getByText(/Fechado/)).toBeVisible();
  await page.waitForTimeout(500); // a folha sobe com animação
  await foto(page, "fechar-o-dia", proj);
  await folhaFechar.getByRole("button", { name: "Fechar o dia" }).click();
  await expect(page.getByRole("heading", { name: "Finalizado" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mover/ })).toHaveCount(0);
  await foto(page, "dia-finalizado", proj);

  // Início: dia finalizado e histórico; a rota de um dia fechado só abre para consulta.
  await page.goto("/inicio");
  await expect(page.getByText("Dia finalizado")).toBeVisible();
  await expect(page.getByRole("region", { name: "Dias anteriores" })).toContainText("2 feitas · 1 não feita · 3 paradas");
  await foto(page, "inicio-historico", proj);
  await page.getByRole("region", { name: "Dias anteriores" }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Finalizado" })).toBeVisible();

  // Reabrir volta para a rota, sem perder as marcas.
  await page.getByRole("button", { name: "Reabrir o dia" }).click();
  await expect(page).toHaveURL(/\/rota$/);
  await expect(page.getByRole("heading", { name: "Linha concluída" })).toBeVisible();

  // O Início agora leva direto para a rota.
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: "Continuar a rota" })).toBeVisible();
});

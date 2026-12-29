/*
 * Minha Linha: service worker enxuto (sem biblioteca).
 * Guarda só o que NÃO é de nenhum motorista: arquivos do app (/_next/static, ícones, mapa) e os
 * quadradinhos do mapa. Páginas e dados (linhas, paradas, endereços, sessão) NUNCA entram no cache:
 * passam direto pela rede, então nada de um usuário aparece para outro no mesmo celular.
 * Sem sinal, quem abre ou recarrega o Início ou a linha vai para /sem-sinal, uma tela igual para todo
 * mundo que lê a linha do dia guardada pela página (lib/rota/copia.ts). As outras telas, e o celular
 * que ainda não tem essa tela, mostram /offline.html.
 */
const VERSAO = "ml-v1";
const FIXOS = `${VERSAO}-fixos`;
const TILES = `${VERSAO}-tiles`;
const MAX_TILES = 300;
const SEM_SINAL = "/sem-sinal";
/** Sinal fraco também é sem sinal: a linha guardada abre se o site não responder neste tempo. */
const ESPERA_MS = 10_000;
/** Mesma regra de lib/rota/copia.ts (TELAS). */
const TELAS_DA_LINHA = /^\/(?:inicio|linha\/[0-9a-f-]{36}(?:\/rota)?)?$/i;
const PRE = ["/offline.html", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(FIXOS).then((c) => c.addAll(PRE)).then(() => self.skipWaiting()));
  // À parte: se não der para guardar a tela agora, o resto instala igual e ela entra quando a linha abrir.
  e.waitUntil(prepararSemSinal().catch(() => undefined));
});

// A página da linha avisa quando abre: a tela sem sinal guardada passa a ser a da versão atual do app.
self.addEventListener("message", (e) => {
  if (e.data === "preparar-sem-sinal") e.waitUntil(prepararSemSinal().catch(() => undefined));
});

/** Guarda /sem-sinal e os arquivos de que ela precisa. A página entra por último: nunca fica pela metade. */
async function prepararSemSinal() {
  const r = await fetch(SEM_SINAL, { cache: "no-cache", credentials: "omit" });
  if (!r.ok || r.redirected) return;
  const html = await r.clone().text();
  const c = await caches.open(FIXOS);
  const arquivos = new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g));
  await Promise.all(
    [...arquivos].map(async (a) => {
      if (!(await c.match(a))) await c.add(a);
    }),
  );
  await c.put(SEM_SINAL, r);
}

const telaSemSinal = () => caches.match(SEM_SINAL, { ignoreSearch: true, ignoreVary: true });

async function abrirTela(req, url) {
  const daLinha = TELAS_DA_LINHA.test(url.pathname);
  // Quem já está na tela sem sinal e tenta voltar espera o quanto precisar.
  const comPressa = daLinha && !req.referrer.includes(SEM_SINAL) && (await telaSemSinal());
  try {
    const rede = fetch(req);
    if (!comPressa) return await rede;
    return await Promise.race([rede, new Promise((_, desistir) => setTimeout(() => desistir(new Error("sinal fraco")), ESPERA_MS))]);
  } catch {
    if (daLinha && (await telaSemSinal())) return Response.redirect(`${SEM_SINAL}?de=${encodeURIComponent(url.pathname)}`);
    return caches.match("/offline.html");
  }
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => !n.startsWith(VERSAO)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(req, nomeCache, so200) {
  const c = await caches.open(nomeCache);
  const achou = await c.match(req);
  if (achou) return achou;
  const r = await fetch(req);
  // 204 (sem cota) e erros não ficam guardados; só resposta boa.
  if (r.ok && (!so200 || r.status === 200)) {
    c.put(req, r.clone()).then(() => (nomeCache === TILES ? aparar(c) : undefined));
  }
  return r;
}

async function aparar(c) {
  const chaves = await c.keys();
  for (let i = 0; i < chaves.length - MAX_TILES; i++) await c.delete(chaves[i]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // gravações (marcar parada etc.) vão direto ao servidor
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(url.pathname === SEM_SINAL ? telaSemSinal().then((r) => r || abrirTela(req, url)) : abrirTela(req, url));
    return;
  }
  const p = url.pathname;
  if (p.startsWith("/_next/static/") || p.startsWith("/maplibre/") || p === "/icon-192.png" || p === "/icon-512.png") {
    e.respondWith(cacheFirst(req, FIXOS, false));
    return;
  }
  if (p.startsWith("/api/tiles/")) {
    e.respondWith(cacheFirst(req, TILES, true).catch(() => new Response(null, { status: 204 })));
  }
  // tudo o mais (páginas em RSC, /api/*) passa direto, sem cache
});

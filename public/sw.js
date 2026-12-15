/*
 * Minha Linha: service worker enxuto (sem biblioteca).
 * Guarda só o que NÃO é de nenhum motorista: arquivos do app (/_next/static, ícones, mapa) e os
 * quadradinhos do mapa. Páginas e dados (linhas, paradas, endereços, sessão) NUNCA entram no cache:
 * passam direto pela rede, então nada de um usuário aparece para outro no mesmo celular.
 * Sem sinal, quem abre ou recarrega uma tela vê /offline.html (as marcas da rota continuam
 * guardadas no celular e saem sozinhas quando o sinal volta).
 */
const VERSAO = "ml-v1";
const FIXOS = `${VERSAO}-fixos`;
const TILES = `${VERSAO}-tiles`;
const MAX_TILES = 300;
const PRE = ["/offline.html", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(FIXOS).then((c) => c.addAll(PRE)).then(() => self.skipWaiting()));
});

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
    e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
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

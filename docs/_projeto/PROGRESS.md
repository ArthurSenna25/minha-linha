# PROGRESS — Minha Linha (manter ≤ 40 linhas; o Claude lê só isto ao retomar)

**Nível:** N2 + IA · **Fase atual:** F3 Entrada + IA (PR aberto) · **Atualizado:** 10/12/2026

## Feito
- Planejamento: PLANO-MESTRE, PRODUCT, ADRS, UX-E-USABILIDADE, prompts.
## F2a Setup — concluída 09/12/2026
- Next 16.5.1 + TS strict + Tailwind v4 + shadcn (init, sem componentes), pnpm 12.23.0, Node 24.
- Vitest (1 teste) e Playwright (chromium+webkit, 360/390; 8 casos) passando. Scripts: dev, build, lint, typecheck, test, test:e2e.
- typecheck = `next typegen && tsc --noEmit` (LayoutProps é tipo gerado pelo Next).
- manifest.ts, página provisória, ícones provisórios (quadrado azul), lib/{rota,geo,ia,db}/README.md, .env.example (só nomes).
- CI (lint+typecheck+test+build) verde no GitHub; e2e fora do CI por decisão.
- Template trouxe cacheComponents + partialPrefetching (mantidos); AGENTS.md integrado via @AGENTS.md no CLAUDE.md.
- Docs mantêm "Lins"/nomes por decisão do dono. lib/rota/ordem.ts é só helper do teste de fumaça.
- NÃO verificado: iPhone real/instalação do PWA, produção/Vercel, e2e no CI, Lighthouse, ícones finais.

## Design system + Supabase nos docs — 09/12/2026 (branch feat/design-system, sem push)
- Banco = Supabase (ADR-006); docs trocados de Neon para Supabase; .env.example com os mesmos 8 nomes.
- app/tokens.css (light/dark via data-theme) + @theme inline no globals.css; IBM Plex Sans 400–700 via next/font/local.
- components/ui: Button, TypeChip, StopCard, StopNode, DayProgress, OfflineBanner, BottomSheet, TextField, RouteLine (+ minha-linha.css do pacote).
- /design: vitrine interna (noindex, fora da navegação, só exemplos) nos dois temas.
- Testes: 18 Vitest novos (renderToStaticMarkup, sem dependência nova) + e2e/design.spec.ts.
- Diferenças do pacote: StopCard sem onClick no cartão (ações vão como filhos); RouteLine exige `stops` (sem paradas inventadas).
- Verificado no notebook: lint, typecheck, 19 Vitest, build, 16 e2e (chromium+webkit 360/390); screenshot webkit 360 conferido.
- Lição: nome de spacing no @theme vira utilitário (ex.: --spacing-btn gerava ml-btn = margem); evitar nomes que colidam com classes ml-*.
- NÃO verificado: iPhone real, contraste medido com ferramenta, fonte do sistema em 130%.

## F2b Banco + login — 10/12/2026 (branch feat/f2b-banco-login, sem push; migrações aplicadas no Supabase 10/12)
- Drizzle 0.45 + postgres.js (pooler, `prepare: false`, pool único no globalThis); getDb/getAuth lazy (build sem env).
- 11 tabelas, RLS ligado em todas, zero policies, anon/authenticated sem privilégio (0001/0002). Migrações 0000–0002 + `drizzle/rollback/*.down.sql`, testadas: aplica, desfaz, reaplica (PGlite).
- Parada já tem prioridade + janela de horário (motorista monta e muda a ordem). `geo_cache` (global, economiza créditos) e `uso_api` (créditos/dia/usuário) prontos para a trava da F4.
- Better Auth 1.7: usuário+senha (plugin username), cadastro público desligado, sem rota /api/auth; login por server action. Limite NOSSO antes do Better Auth: 5/15 min por usuário, 30 por IP (Upstash; banco se faltar). Cookie HttpOnly, Lax, Secure em https, sessão 30 dias.
- Telas /entrar (erro, carregando, mantém usuário) e /inicio ("Olá"); proxy.ts filtra cookie, página confere sessão no banco. Conta: `pnpm conta:criar -- --usuario x --nome "X"` (senha no terminal).
- Verificado: lint, typecheck, 34 Vitest (inclui Better Auth real em PGlite), build, 36 e2e (login, cookie falso, senha errada, bloqueio; chromium+webkit 360/390, banco PGlite local).
- Lição: servidor PGlite + postgres.js falha com "unnamed prepared statement" → e2e usa DB_TESTE_PGLITE=1 (1 conexão, sem fetch_types).
- Supabase: `pnpm db:migrar` 0 → 11 tabelas, RLS em todas; advisors só com o aviso esperado "RLS sem policy"; anon/authenticated com 0 privilégios.
- NÃO verificado: login real contra o Supabase (falta criar a 1ª conta), iPhone real, produção/Vercel, Upstash real no login, e2e no CI.

## F3 Entrada + IA — 10/12/2026 (branch claude/project-thread-94xp60)
- /linha/nova: falar (MediaRecorder, toque para gravar/parar, até 4 min), foto do papel (até 3, canvas ≤ 1600 px, sem EXIF), colar/digitar, ou digitar parada a parada.
- /api/extrair: sessão → tamanho/formato → 15/h por usuário → trava diária (uso_api, 100/dia, dia do Pacífico) → Gemini por fetch (sem SDK). Áudio/foto não são salvos.
- Modelo: gemini-3.5-flash-lite (reserva 3.1-flash-lite). Flash comum levou 17–41 s; Lite 2–6 s. Esquema com maxItems foi recusado ("too many states").
- Acerto (pnpm ia:avaliar, listas fictícias em lib/ia/ouro): texto 100% (230/230 campos, 3 listas). Áudio TTS fictício (gravado pelo Chromium em webm, m4a, ogg): 98,2% (só "Sete"→"7"). Foto manuscrita simulada: 100% (19/19).
- Conferência: cartões, amarelo quando falta endereço/cidade, editar em folha, tirar com Desfazer 5 s, rascunho no localStorage. Salvar cria/troca a linha de hoje (rascunho); /linha/[id] confere o dono.
- Migração 0003: parada.endereco (endereço conferido; o formatado fica para o mapa na F4).
- Verificado: lint, typecheck, Vitest, build, e2e (chromium+webkit 360/390; IA simulada por page.route).
- NÃO verificado: celular real (Android/iPhone), microfone e câmera reais, áudio de pessoa de verdade com ruído, lista real do motorista-piloto, chave do Gemini na Vercel.

## Próximo (1 fase)
- Em paralelo: F2a setup sem chaves (PASSO-A-PASSO.md §3), pode rodar antes da F0 acabar.
- F0: conversa com o motorista-piloto, foto do papel, registro de 1 dia, teste do Spoke, spike (geo ≥ 90%, IA ≥ 95%).
## Decisões e premissas
- 09/12 PWA, otimização atrás de adaptador `otimizar()`, Gemini Flash grátis — ADRS.md.
- 09/12 **REGRA MÁXIMA: sempre gratuito, nenhuma conta com cartão; se algo pedir cartão, parar.** Google Maps DESCARTADO (pedia cartão + pré-pagamento ~R$ 170). Mapas/endereços = Geoapify Free (3.000 créditos/dia, sem cartão); ordem pelo nosso código (vizinho mais próximo + 2-opt) — ADR-007 (substitui 002/003, revê 005).
- 09/12 Entregas em **várias cidades da região**, não só Lins: geocodificação com filtro BR + viés para a base, sem retângulo; quantas cidades = premissa a confirmar.
- 10/12 Cota Geoapify focada em 1 motorista (o motorista-piloto, até ~59 paradas/dia), mas pronta para escalar: provedor trocável, cache de endereços, contador diário com trava.
- 10/12 O motorista monta a própria ordem; coletas podem ter horário; o chefe às vezes pede prioridade; tudo muda no dia. A otimização é sugestão, nunca imposição.
- 09/12 Spike `spike/geoapify/` (fora do git): 10 endereços públicos → 6 com número, 2 rua, 2 centro de cidade; 10 créditos. Falta o teste com 30 endereços reais (o motorista-piloto faz depois).
## Não verificado ainda
- Todas as premissas de PLANO-MESTRE §10; nome "Minha Linha" (falta conferir INPI e registro.br); política da transportadora (R1).
## Usabilidade (hesitações observadas → correção)
- —
## Provisório
- Nome do produto; endereços de exemplo no design.
## Pendências / bloqueios
- Respostas da F0.
## Mudanças de escopo aprovadas
- —
## Backlog
- Painel do gestor · janelas de horário (Route Planner do Geoapify ou VROOM) · foto do canhoto · comando de voz "próxima" · app nativo/geofence · multi-empresa.
## Consumo
- —

# PROGRESS — Minha Linha (manter ≤ 40 linhas; o Claude lê só isto ao retomar)

**Nível:** N2 + IA · **Fase atual:** F0 Validação (F2a concluída; design system portado) · **Atualizado:** 09/12/2026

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

## Próximo (1 fase)
- Em paralelo: F2a setup sem chaves (PASSO-A-PASSO.md §3), pode rodar antes da F0 acabar.
- F0: conversa com o motorista-piloto, foto do papel, registro de 1 dia, teste do Spoke, spike (geo ≥ 90%, IA ≥ 95%).
## Decisões e premissas
- 09/12 PWA, otimização atrás de adaptador `otimizar()`, Gemini Flash grátis — ADRS.md.
- 09/12 **REGRA MÁXIMA: sempre gratuito, nenhuma conta com cartão; se algo pedir cartão, parar.** Google Maps DESCARTADO (pedia cartão + pré-pagamento ~R$ 170). Mapas/endereços = Geoapify Free (3.000 créditos/dia, sem cartão); ordem pelo nosso código (vizinho mais próximo + 2-opt) — ADR-007 (substitui 002/003, revê 005).
- 09/12 Entregas em **várias cidades da região**, não só Lins: geocodificação com filtro BR + viés para a base, sem retângulo; quantas cidades = premissa a confirmar.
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

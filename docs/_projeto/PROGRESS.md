# PROGRESS — Minha Linha (manter ≤ 40 linhas; o Claude lê só isto ao retomar)

**Nível:** N2 + IA · **Fase atual:** F0 Validação (F2a concluída em paralelo) · **Atualizado:** 09/12/2026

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

## Próximo (1 fase)
- Em paralelo: F2a setup sem chaves (PASSO-A-PASSO.md §3), pode rodar antes da F0 acabar.
- F0: conversa com o motorista-piloto, foto do papel, registro de 1 dia, teste do Spoke, spike (geo ≥ 90%, IA ≥ 95%).
## Decisões e premissas
- 09/12 PWA, Google Maps Platform, Routes com otimização atrás de adaptador, Gemini Flash grátis — ADRS.md (propostas).
- 09/12 REGRA: custo zero até vender/escalar, garantido por cotas abaixo da franquia + IA sem faturamento (ADR-005).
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
- Painel do gestor · janelas de horário (Route Optimization) · foto do canhoto · comando de voz "próxima" · app nativo/geofence · multi-empresa.
## Consumo
- —

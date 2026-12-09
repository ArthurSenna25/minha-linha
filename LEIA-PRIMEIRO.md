# Minha Linha — o que fazer, na ordem

1. **Leia** `docs/_projeto/PLANO-MESTRE.md` (15 min) e `docs/_projeto/UX-E-USABILIDADE.md` (10 min).
2. **Fase 0 com o motorista-piloto** — `docs/_projeto/VALIDACAO-COM-O-MOTORISTA.md`: conversa, foto do papel, registro de 1 dia, teste do Spoke. Traga as respostas para o chat: elas podem mudar 2 decisões (mais de 25 paradas ou horários rígidos de coleta).
3. **Contas e chaves, custo zero** — `docs/_projeto/SETUP-CONTAS-E-CHAVES.md`: **regra máxima: sempre gratuito, nenhuma conta com cartão** (Geoapify Free para mapas e endereços; Google Maps descartado), IA em projeto sem faturamento, Supabase/Upstash/Vercel grátis, repo público (sem dados reais nem chaves).
4. **Spike** (1 sessão do Claude Code em pasta descartável): 30 endereços + 3 listas reais. Só siga se bater as metas.
5. **Claude Design** — `docs/_projeto/PROMPT-CLAUDE-DESIGN.md` A → F. Teste o protótipo com o motorista-piloto **antes** do handoff. ⚠ Exporte antes de 14/12/2026.
6. **Repositório** (feito em 09/12/2026, só falta a F2a do `PASSO-A-PASSO.md` §3): copie o `docs/` do docs-kit v5 para a raiz, depois esta pasta por cima (`CLAUDE.md` na raiz, `docs/_projeto/`).
7. **Claude Code** — `docs/_projeto/PROMPTS-CLAUDE-CODE.md`: prompt mestre em plan mode, depois F2 → F8, uma fase por sessão.
8. **Piloto** de 2 semanas com o motorista-piloto; métricas em PLANO-MESTRE §9; depois 2–3 colegas.

Estrutura:
```
CLAUDE.md
LEIA-PRIMEIRO.md
PASSO-A-PASSO.md          repo GitHub, PowerShell, prompt F2a, prompts A e B do Claude Design
docs/_projeto/
  PLANO-MESTRE.md          visão, triagem, pesquisa, arquitetura, custos, fases, riscos
  UX-E-USABILIDADE.md      persona, princípios, fluxo, micro-interações, testes com o motorista-piloto
  PRODUCT.md               histórias, RF/RNF (MoSCoW)
  ADRS.md                  4 decisões caras de reverter
  PROMPT-CLAUDE-DESIGN.md  design system + 13 telas + protótipo + handoff
  PROMPTS-CLAUDE-CODE.md   prompt mestre + F2…F8
  VALIDACAO-COM-O-MOTORISTA.md   Fase 0
  SETUP-CONTAS-E-CHAVES.md
  PROGRESS.md
```

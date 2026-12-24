# CLAUDE.md — Minha Linha
@docs/00-TRIAGEM-E-PROFUNDIDADE.md
@AGENTS.md

## Contexto
PWA mobile-first para motoristas de coleta e entrega (1º usuário: motorista da transportadora regional de Lins; até 15). Recebe a lista do dia por voz/foto/texto, a IA extrai as paradas, o Geoapify acha os endereços, o app monta a rota **na ordem da lista** (ordem de carregamento, ADR-008) e conduz parada a parada abrindo Waze/Maps. Nível: N4 + IA desde 24/12/2026, com empresas e papéis (ADR-011; triagem original em docs/_projeto/PLANO-MESTRE.md §2). **Usabilidade é requisito central:** toda tela cumpre docs/_projeto/UX-E-USABILIDADE.md §2.

## Comandos
dev: `pnpm dev` · build: `pnpm build` · lint: `pnpm lint` · tipos: `pnpm typecheck` · testes: `pnpm test` · e2e: `pnpm test:e2e`

## REGRA MÁXIMA
**SEMPRE GRATUITO. Sem cartão, sem plano pago, nenhuma chance de cobrança. Se qualquer serviço, conta, dependência ou passo pedir cartão, upgrade ou pré-pagamento: PARE e pergunte ao dono.** (Google Maps foi descartado por isso: ADR-007.)

## Regras do projeto (além das permanentes abaixo)
- A ordem das paradas é a da lista que o motorista passou (ordem de carregamento do caminhão, ADR-008): **nada reordena sozinho**, nem código nem IA; só o motorista mexe. A IA só extrai e explica. Nada vai para a linha sem confirmação dele.
- Mapas e endereços: **Geoapify plano Free** (ADR-007). Atribuição "Powered by Geoapify" + © OpenStreetMap sempre visível. Coordenada guardada só quando confirmada pelo motorista.
- **Custo zero (ADR-005 revista pela ADR-007):** nenhuma dependência ou serviço pago. Toda chamada ao Geoapify/IA passa pelo contador diário no banco (parar bem antes de 3.000 créditos/dia) e, se a cota acabar, o app cai no modo manual sem quebrar.
- Áudio e foto nunca são salvos. Chamadas a IA e mapas: autenticadas, com rate limit por usuário e limite de tamanho.
- Toda linha/parada/evento pertence a um usuário: checar dono em TODA rota e action e acessar o banco por `comoUsuario()` (ADR-010), nunca `getDb()`.
- Papéis e convites (ADR-011): quem pode dar ou tirar acesso é decidido no banco (`privado.pode_dar`); a tela só repete. Vínculo nunca é apagado, só encerrado.
- Estado do modo rota salvo a cada ação (local + servidor); o app sempre retoma na parada atual.
- Copy no vocabulário do motorista (linha, entrega, coleta, base, "Não deu"). Sem jargão técnico na interface.

## Regras permanentes
- Profundidade proporcional ao nível. Nenhuma camada, lib ou dependência extra sem justificativa de 1 linha.
- Server Components por padrão; `"use client"` só com interatividade real.
- Valide toda entrada com Zod no servidor. Nunca interpole entrada em SQL.
- Nunca mascarar erro (`any`, `@ts-ignore`, `.d.ts` falso). Mesmo erro 3×: pare e diagnostique a causa raiz.
- Dependência: uma por vez; confirmar que o pacote existe e é o correto; validar antes da próxima.
- Nunca ler nem imprimir `.env`/chaves. Segredos só em `.env.local`.
- Tela pronta = screenshot Playwright (360 e 390, webkit) conferido, não "o código parece certo".
- Nunca invente dado (endereço, cliente, coordenada): exemplo marcado como exemplo.
- Não diga "pronto" sem checar o estado real e liste o que NÃO foi verificado (iPhone real, produção, campo).
- Bug: erro real (console/Network/log) antes de teoria.
- Parar com ~70% da janela: commit + `docs/_projeto/PROGRESS.md`.
- Extras fora do escopo vão para o Backlog do PROGRESS.

## Quando ler cada doc (só se o gatilho ocorrer)
produto/requisitos → `docs/_projeto/PRODUCT.md` · decisões → `docs/_projeto/ADRS.md` · telas/UX → `docs/_projeto/UX-E-USABILIDADE.md` e `DESIGN.md` · fase atual → `docs/_projeto/PROMPTS-CLAUDE-CODE.md` · stack → `docs/05` · banco → `docs/07` · auth/LGPD → `docs/08` · IA no produto → `docs/05 §8` e `08 §7` · QA → `docs/09`.

## Fluxo por fase
Plan mode → plano curto → implementar → verificar (build/lint/tsc + testes + screenshot) → commit → PROGRESS (≤ 15 linhas) → `/clear`.

## Ferramentas
Plano/TDD/debug: superpowers · Docs de lib: Context7 · Visual: Claude Design → Impeccable/frontend-design · Verificação: Playwright (webkit) · Revisão de segurança: ECC só quando pedido.

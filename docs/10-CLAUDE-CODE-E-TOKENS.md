# 10 · Como o Claude trabalha: contexto, tokens e ferramentas

**Quando ler:** dúvida sobre como conduzir a sessão, economizar tokens ou qual ferramenta usar. O essencial já está no `CLAUDE.md`.

## 1. Fato central
O contexto é o recurso mais importante: cada mensagem, arquivo lido e saída de comando entra nele, e o desempenho cai conforme enche (documentação oficial do Claude Code). No plano Pro, o limite de uso também é compartilhado com o claude.ai. Economizar contexto = qualidade + limite.

## 2. Regras de economia (obrigatórias)
1. **Profundidade proporcional** ao nível (`00`). É a maior economia.
2. Não releia arquivos grandes; busque com `rg`/Graphify; leia trechos (`view_range`). Não liste árvores inteiras.
3. Filtre saída de comandos (`| head`, `--quiet`). O RTK comprime saída automaticamente; se algo parecer **cortado** em diagnóstico, rode com `rtk bypass <cmd>`.
4. Dependência: uma por vez, só se necessária, e confirmando que o pacote existe e é o correto.
5. **Uma fase por sessão.** `/clear` ao trocar de assunto; `/compact` com instrução do que preservar em sessões longas; `/context` para ver o consumo.
6. Termine cada fase atualizando `docs/_projeto/PROGRESS.md` (≤ 15 linhas: feito, próximo, decisões, pendências). A próxima sessão lê só isso.
7. Plan mode quando a mudança tem várias etapas, toca vários arquivos ou é desconhecida. Se o diff cabe em uma frase, **pule o plano**.
8. Investigação ampla (ler muito código) vai para **subagente**: ele gasta o contexto dele e devolve um resumo.
9. Não explique o que não foi pedido; resposta curta para tarefa curta.

## 3. Como pedir (prompts que funcionam)
- **Específico:** arquivo (`@caminho`), comportamento esperado, restrições, "fora de escopo".
- **Com verificação:** diga como provar que funcionou (comando, teste, screenshot). Dar ao Claude um jeito de se verificar é o maior multiplicador de qualidade.
- **Bug:** descreva o sintoma, o lugar provável e o erro exato; peça causa raiz antes de corrigir.
- **Referências:** aponte um componente existente como padrão em vez de descrever o estilo.
- **Rédea:** corrija cedo e com frequência; interrompa e redirecione em vez de deixar seguir errado.

## 4. Modelo e esforço
Sonnet para quase tudo; modelos maiores (mais caros no limite) só para arquitetura difícil, bug obscuro ou planejamento N3+. Padrão que funcionou: modelo maior em esforço alto para **planejar**, Sonnet para construção rotineira. Reduza o esforço/pensamento em tarefa simples (`/model`). Modelos gratuitos via gateway foram instáveis (404/429/503 em série); um plano pago resolveu. O Fable não está no uso incluído no Pro (roda em créditos pagos); confira o que o seu plano cobre em `/model`.

## 5. Anti-loop e honestidade
Mesmo erro 3×: pare, diagnostique a causa raiz, mostre ao humano. Nunca mascarar erro (`any`, `@ts-ignore`, `.d.ts` falso, apagar teste). Se não tem certeza de que algo funciona, diga e verifique; não afirme "pronto" sem evidência (build, teste, screenshot).

## 6. Vibe coding profissional
O termo (Karpathy, 2025) descreve "se entregar às vibrações" sem ler o código. Para trabalho de cliente, o padrão é **engenharia assistida por IA**: você continua responsável. Passos pequenos, diff lido nas partes sensíveis, testes como rede de segurança, commits frequentes, checkpoints (`/rewind`) para desfazer.

## 7. Precedência entre ferramentas (padrão sugerido — alinhe ao seu CLAUDE.md global)

| Tarefa | Use | Não use junto |
|---|---|---|
| Brainstorm / plano | superpowers (brainstorming, planos) | `ecc` planner |
| TDD / debugging | superpowers | `ecc` tdd-guide |
| Mapa do código | Graphify | releitura por grep amplo |
| Doc de biblioteca | Context7 | memória do modelo |
| Visual: forma e refino | Claude Design → Impeccable (`shape`, `audit`, `polish`) + frontend-design | taste/emil, salvo pedido |
| Verificar UI | Playwright (webkit) | "parece certo" |
| Perf/debug de página | Chrome DevTools MCP | — |
| Revisão final N2+ | subagente/skill de code review | — |
| Segurança, build-fix, varredura | ECC (`/security-scan`, `/build-fix`) quando pedido | — |

**Conflito conhecido:** as regras `common/` do ECC mandam usar o `planner` e o `tdd-guide` dele, enquanto a tabela acima prefere o superpowers. Decida uma vez, num projeto real: rode uma tarefa pequena com cada um, escolha o que rendeu melhor e registre a decisão no `CLAUDE.md` global. Enquanto não decidir, siga esta tabela.

**N0/N1:** use no máximo superpowers (brainstorming leve) + frontend-design/Impeccable + Playwright. Nada de acionar 5 plugins por tarefa.

## 8. Hooks e permissões
Hooks de plugins (ECC GateGuard, RTK) rodam em chamadas de Bash; o primeiro Bash da sessão pode pedir fatos antes de liberar — informe-os e repita. Em instalações, mantenha o modo manual de permissão. Não desligue hooks de segurança por conveniência.

## 9. Sessão típica (N0)
Triagem (plan mode) → aprovar → scaffold → seção 1 → verificar → commit → seção 2 → ... → `/clear` → QA → deploy. Cada passo cita este fluxo, não o reexplica.
## 10. Diagnóstico e prompts (lições de produção)

- **Diagnostique com o erro real** (console, Network, log) antes de teorizar. A causa de imagens sumidas numa galeria ficou sem confirmação justamente por faltar esse dado. Modelo: `templates/prompt-bug-diagnostico.md`.
- **Meça em vez de supor** (ex.: o bug de hash foi medido antes de corrigir).
- **Auditoria só leitura antes de editar:** mapear ocorrências, depois mudar arquivo por arquivo com teste a cada passo.
- **O agente pode relatar o sintoma certo e propor a correção errada** (o hook que ele sugeriu já existia e não resolvia; a causa era um timeout cego). Pergunte "como você provaria isso?".
- **Prompts atômicos** (1–2 bugs) quando o agente tem limite de chamadas: um erro de "worker request limit" levou a prompts menores.
- Gates antes de commit: `tsc --noEmit`, lint, build, testes, Playwright em chromium **e** webkit. Liste sempre o que não foi verificado.

## 11. Disciplina de sessão

- **Parar com ~70% da janela:** commit + `PROGRESS.md`; acompanhar com `/usage`, `/context`, `/clear`, `/cost`.
- **Não dizer que algo está pronto sem checar o estado real** (merge e deploy). Em um projeto isso falhou duas vezes; passou-se a usar `gh pr view`, `get_deployment`, `git ls-remote`.
- **Não peça ao humano passos avulsos** que o Claude pode verificar sozinho.

## 12. Vários agentes e PRs

- **Um terminal do Claude Code por pasta ou `git worktree`.** Uma branch trocou embaixo do agente quando se usou `--delete-branch`/`git switch` com ele rodando.
- Conflito em arquivo compartilhado: PRs pequenos, um dono por arquivo. Janelas de merge e trava no próprio comando (`reviewDecision = APPROVED`) depois que um PR entrou sem aprovação por erro de comando. Detalhe em `12 §1`.

## 13. Ambiente e ferramentas (pegadinhas confirmadas)

- Plugin instalado dentro de um projeto fica no **escopo do projeto**; um caso foi `enabledPlugins` duplicado em dois `settings.json`.
- O MCP da 21st.dev autentica com cabeçalho `x-api-key`, não `Authorization: Bearer`.
- Windows/PowerShell: sintaxe própria (`Remove-Item`, não `rm -rf`).
- Alguns projetos proíbem um MCP específico (um caso: Playwright MCP em loop infinito); registre a proibição no `CLAUDE.md` do projeto.
- O Claude (chat) não tem shell no seu PC: só lista, copia e grava arquivos. Preview da Vercel vale ≈ 23 h e por navegador. `filter_project_envs` mostra nomes, nunca valores.
- Peça "estude e salve referências" e deixe o resultado no projeto para reutilizar.

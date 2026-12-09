# 12 · Equipe, entrega com prazo duro e vendas (para o humano)

**Quando ler:** trabalho em time (PRs), hackathon/regulamento, prospecção e preço de freela, vídeo de demonstração. O Claude não lê este arquivo, salvo se você pedir.

## 1. Trabalho em equipe e PRs

- **Trabalho sem push é invisível.** Combine plano B antes: uma pessoa ficou um dia sem entregar nem responder e a IA ficou sem dono (≈ 1h40 gastas cobrindo). Regra usada: responder no grupo em até 1 h e dar push em horários fixos (14h e 20h).
- **Concentração é risco.** Quem faz 60% dos PRs, é o único a mergear e trabalha até a madrugada produz os erros de processo à noite (branch trocada, merge errado). Resposta: redistribuir funções, janelas de merge, parar a uma hora combinada.
- **Volume de PR não mede valor.** Quem fez 2 PRs foi o revisor de maior retorno; os bugs de dinheiro saíram dos retestes dele.
- **Tarefa pequena, com dono ativo e critério de aceite claro, funciona** (inclusive para iniciantes); tarefa ambígua de UI funciona mal.
- **Revisão adversarial vence os testes de quem escreve.** O testador externo acha o que o autor não cobriu.
- **Trave o comando de merge:** `reviewDecision = APPROVED` e estado `CLEAN` no próprio comando; comandos colados juntos ignoram condições escritas.
- **Um terminal do Claude Code por pasta/worktree** (`10 §12`). Conflito em arquivo compartilhado: PRs pequenos e um dono por arquivo.
- **Crédito honesto:** diga o que você dirigiu, o que o agente escreveu e o que é do time. Não escreva "mentor" sem evidência de ensino.

## 2. Hackathon e entrega com regulamento

- **Releia o regulamento oficial.** Um projeto usou critérios de outro programa; os oficiais eram 4 critérios de peso igual, com nota mínima.
- **Congelamento:** depois do envio, nenhum commit em nenhum branch (nem Dependabot, README ou typo). O júri avalia o último commit até o prazo; demo e vídeo precisam ficar no ar.
- **Meta interna mais cedo que o prazo oficial** (enviou com 1h59 de folga). Rascunho inicial pode só liberar créditos de patrocinador: confira o que ele muda.
- **Aceite do regulamento é em nome do time:** quem envia confirma o "de acordo" dos demais.
- **Corte por gate:** cada recurso só entra se passar no celular real no horário combinado.
- **O jurado vai clicar:** a copy só promete o que o app faz (`03 §10`). Demo isolada por visitante (`05 §8`).
- **Repo público (MIT) até a data exigida**; zero commits após o envio.
- Confirme **presença na final** e formato do pitch dentro do prazo exigido.

## 3. Prospecção e preço (freela)

- Mensagem curta, que **termina em pergunta fácil de responder**. Não cutuque no mesmo dia em que o cliente disse que vai olhar. No máximo ~2 follow-ups antes da mensagem de despedida.
- **Prévia personalizada** vale mais para quem respondeu com pergunta ("quanto é?"). Prévia com a marca do cliente só em **privado**; nunca poste em público sem autorização.
- **Sinal ≠ resultado.** Resposta rápida ou pergunta de preço é sinal de interesse, não venda. Só registre venda confirmada.
- **Preço:** oferta cheia + condição à vista (um caso: R$ 800, R$ 720 no Pix). Pacote por valor, não por hora (`01 Fase 0`). Promessa só se existir.
- **Captação em vídeo (TikTok/Reels):** vídeo curto, gancho forte no início, espere 24–48 h antes de julgar o alcance; tom que não pareça vendedor.
- Hospedagem e domínio no nome do cliente (`05 §5`).

## 4. Vídeo de demonstração (até ~3 min)

- Roteiro por takes (ex.: 19 takes por 4 apresentadores), estrutura "anota, calcula, avisa e orienta" e uma frase de fecho forte. Grave **depois** que o produto está fechado.
- **Honestidade:** o que não existe aparece como "ainda não existe".
- **Legenda por texto do roteiro erra 0,2–0,6 s;** use timestamps de palavra do Whisper. Whisper trava em clipe mudo (rode separado). Clipe de tela sem microfone sai mudo no pipeline.
- Voz sempre à frente: **-16 LUFS** e áudio nivelado entre apresentadores. **Nunca sobrescreva versões.**
- **Privacidade nos takes:** corte ou borre notificação, e-mail real, tela da Vercel/Supabase.
- Edição "de agência" pede takes limpos, storyboard aprovado e legenda conferida mais do que ferramenta nova.

## 5. Padrões que se repetiram

Promessa maior que o produto · casos extremos de entrada (dinheiro) · diferença entre ambientes (preview, iPhone, produção) · regra de segurança só onde nasceu · arquivo compartilhado · estado dito sem checar. **O que não aconteceu** (até 26/11 no projeto de time): vazamento de segredo, produção quebrada por merge, regressão de testes, rollback.

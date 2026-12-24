# UX e Usabilidade — Minha Linha (requisito central, não acabamento)

> Regra do projeto: **se o motorista precisar pensar, a tela está errada.** Usabilidade tem o mesmo peso que "a rota está certa". Uma tela só é aprovada depois de passar no teste com o motorista-piloto (§6).

## 1. Quem usa e em que situação

**Persona principal — "Seu Zé", motorista de coleta e entrega**
- 40–55 anos, usa WhatsApp e Waze todo dia, não gosta de "aplicativo complicado".
- Usa o celular **na cabine, com o caminhão parado**, às vezes com sol na tela, mão suja ou de luva, pressa porque o cliente está esperando.
- Atenção disponível: **5 segundos por olhada**. Lê o endereço, toca um botão, volta a dirigir.
- Medo: "e se eu apertar errado e perder tudo?". Desejo: "terminar mais cedo e bater a meta".
- Vocabulário dele: *linha, entrega, coleta, nota, cliente, base, voltar pra base*. Nunca: *waypoint, otimização, geocodificação, stop*.

**Momentos de uso (jornada)**
| Momento | Onde | Tempo que ele tem | O que precisa |
|---|---|---|---|
| Montar a linha | Base, antes de sair | 2–5 min | Passar a lista inteira sem digitar endereço por endereço; confiar na ordem |
| Ir para a próxima | Cabine, parado | 3–5 s | Ver o endereço e abrir o Waze com 1 toque |
| Concluir parada | Na porta do cliente ou de volta à cabine | 2–3 s | 1 toque "Feito", sem tela extra |
| Algo deu errado | Cliente fechado, endereço errado | 10 s | Marcar o motivo em 1 toque e seguir |
| Nova coleta no meio do dia | Ligação da base | 30 s | Falar o endereço e o app encaixar no melhor lugar |
| Fim do dia | Base | 1 min | Ver o que fez e mandar o resumo |

## 2. Dez princípios de design (critérios de aceite de toda tela)

1. **Uma ação principal por tela**, num botão grande na parte de baixo (zona do polegar). Ações secundárias são menores e nunca competem.
2. **Botões ≥ 56 px de altura** (ações principais 64 px); espaço ≥ 12 px entre botões que fazem coisas diferentes.
3. **Texto:** endereço da parada ≥ 22 px; corpo ≥ 17 px; números (km, horário, 7/20) em fonte com dígitos de mesma largura.
4. **Sol forte:** tema claro de alto contraste como padrão (texto ≥ 7:1 sempre que possível, mínimo AA 4,5:1); modo escuro automático à noite como opção.
5. **Entrega e Coleta** com **cor + ícone + palavra**, iguais em todas as telas. Ex.: Entrega = azul + caixa saindo; Coleta = âmbar + caixa entrando.
6. **Nada se perde:** toda ação salva na hora; "Desfazer" por 5 s depois de "Feito" ou "Não deu" (em vez de pop-up "tem certeza?").
7. **Zero digitação no meio da rota.** Voz e toque. O teclado só aparece na conferência da lista, na base.
8. **Fala a língua dele:** "Montar minha linha", "Próxima parada", "Não deu", "Voltar pra base". Erros explicam o que fazer: "Não achei esse endereço. Toque para marcar no mapa."
9. **Sempre mostrar onde ele está no dia:** barra "7 de 20 · 3 coletas faltando" visível no modo rota.
10. **Confiança antes de ação:** antes de "Iniciar", mostrar o mapa da linha e "economia de X km". Paradas duvidosas em amarelo **bloqueiam** o início até confirmar (com opção "seguir assim mesmo").

## 3. Fluxo principal (caminho feliz em toques)

```
Início ─[Montar minha linha]→ Nova linha ─[🎤 segurar e falar | 📷 foto do papel | ⌨ colar texto]
  → Lendo a lista… (3–8 s, mostra as paradas aparecendo uma a uma)
  → Conferir paradas (lista; amarelas pedem confirmação) ─[Montar a linha]
  → Linha montada (mapa numerado + "64 km · 3h10 · economizou 23 km") ─[Iniciar]
  → Em rota: PARADA 1 de 20 ─[Abrir no Waze] … volta ─[Feito ✓] → PARADA 2 …
  → Última ─[Voltar pra base] → Fim do dia ─[Mandar resumo no WhatsApp]
```
Meta: **do papel na mão ao "Iniciar" em menos de 3 minutos, com no máximo 6 toques fora da conferência.**

## 4. Detalhes que fazem a diferença (micro-interações)

- **Botão de voz "segurar para falar"** (como áudio do WhatsApp, gesto que ele já conhece), com onda sonora e contador; soltar = enviar; arrastar para o lado = cancelar.
- **Foto do papel** com moldura-guia e dica "enquadre a lista inteira"; aceitar 2–3 fotos se o papel tiver várias páginas.
- **Conferência:** cada parada é um cartão: tipo (chip), cliente, endereço, cidade, observação. Tocar no cartão edita; arrastar para reordenar não existe nessa tela (é na "Linha montada").
- **Parada atual:** o cartão ocupa 70% da tela; botões grandes "Abrir no Waze" (ou Maps, conforme ajuste), "Feito", "Não deu"; link pequeno "Pular por agora".
- **"Não deu"** abre folha inferior com 5 motivos grandes (Fechado · Ninguém pra receber · Endereço errado · Cliente recusou · Outro (falar)). 1 toque e segue.
- **Vibração curta** ao concluir; som opcional.
- **Retomada:** abrir o app depois do Waze cai direto na parada atual, com um aviso discreto "Você estava indo para Rua X. Chegou?" [Feito] [Ainda não].
- **Estados vazios ensinam:** primeira vez → "Fale sua lista assim: 'entrega na Rua Tal, 120, centro de Lins; coleta na…'".
- **Onboarding de 3 telas no máximo**, pulável, com o próprio motorista-piloto narrando no vídeo opcional.

## 5. Acessibilidade e robustez

- Áreas de toque ≥ 48 px mesmo em ícones; foco visível; leitor de tela com rótulos em português.
- Respeita fonte grande do sistema (layout não quebra com 130%).
- Sem informação só por cor; sem gesto obrigatório escondido (todo gesto tem botão equivalente).
- `prefers-reduced-motion` respeitado; animações ≤ 250 ms, só `transform`/`opacity`.
- Sem internet: faixa no topo "Sem sinal — suas marcações estão guardadas e serão enviadas". Links do Waze funcionam com coordenada salva. Recarregou sem rede: abre a linha do dia guardada no celular (ADR-013).

## 6. Testes de usabilidade com o motorista-piloto (obrigatórios por fase)

| Quando | Teste | Passa se |
|---|---|---|
| F1 (protótipo do Claude Design no celular) | **5 segundos:** mostrar a tela "Em rota" por 5 s e perguntar "o que você faz agora?" | Responde "abro o Waze" ou "marco feito" sem hesitar |
| F1 | **Tarefa:** "monte a linha com este papel" no protótipo clicável, pensando em voz alta | Completa sem ajuda; anotar cada hesitação |
| F3 | Falar a lista real dele em voz natural | IA acerta ≥ 95% das paradas; ele entende a conferência |
| F6 | **Dia de campo** com o app real, você junto ou ele gravando áudio de comentários | Zero estado perdido; ele não volta para o papel |
| F9 | Questionário curto (SUS adaptado, 5 perguntas) + "você indicaria para um colega?" | Nota ≥ 8 e ele usa sem você pedir |

Registro: cada hesitação vira item no `PROGRESS.md` (seção "Usabilidade") com a tela e a correção. **Corrigir no Claude Design, não no código** (aprendizado do docs/01 Fase 6).

## 7. Anti-padrões proibidos

Menu hambúrguer com funções essenciais · confirmação "tem certeza?" para ações reversíveis · texto cinza-claro sobre branco · ícone sem rótulo · carrossel · modais em cima de modais · tutorial longo obrigatório · jargão técnico · animação que atrasa a ação · pedir permissão de GPS/microfone antes de explicar para quê (pedir no momento do uso, com frase curta).

## 8. Painel do despachante (trabalho de escritório)

- Serve para celular, tablet, notebook e PC, sem versão separada: no celular é uma tela por vez; do tablet em diante, motoristas e linha ficam juntos; no PC, o detalhe da parada abre ao lado.
- Quase nada para digitar: colar a lista, conferir as colunas uma vez, inverter se vier ao contrário.
- Tudo que se arrasta também se faz por botão ou teclado. Ação que vai para o celular do motorista tem botão próprio ("Enviar para…") e pode ser desfeita até ele começar.
- O número da parada é a posição no caminhão: depois de enviada, nunca muda; parada nova entra no fim.
- Problema aparece onde se resolve ("1 parada está sem endereço. Toque nela para completar").

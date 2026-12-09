# Prompts para o Claude Design — Minha Linha

Ordem: A (design system) → B (3 direções da tela-chave) → C (todas as telas na direção escolhida) → D (refinos, 1 por mensagem) → E (protótipo clicável para o teste com o motorista-piloto) → F (handoff).
Antes de começar: tenha em mãos 1 foto real do papel da lista (dados borrados) e 2 prints do Waze do motorista-piloto. Use **copy real** (endereços de exemplo de Lins marcados como exemplo).
⚠ Claude Design fecha em 14/12/2026: exporte tudo antes.

---

## A · Design system
```
Crie o design system do app "Minha Linha": app de celular para
motoristas de caminhão de coleta e entrega de transportadora no interior de SP.
O motorista usa o app NA CABINE, COM O CAMINHÃO PARADO, sob sol forte, com pressa,
às vezes de luva. Tem 5 segundos de atenção por olhada. Idade 40–55, usa WhatsApp
e Waze todo dia e odeia app complicado.

Sentimento: confiável, robusto, calmo. Parece ferramenta de trabalho boa
(como um painel de caminhão bem feito), não app de startup.
Anti-referências: apps de delivery coloridos e infantis; dashboards cheios de
gráfico; glassmorphism; gradientes roxos; texto cinza-claro; ícones sem rótulo.

Tokens:
- Tema claro de altíssimo contraste como padrão (legível no sol) + tema escuro
  para a noite. Texto principal com contraste ≥ 7:1.
- Cores semânticas FIXAS: ENTREGA (proponha um azul forte) e COLETA (proponha
  um âmbar/laranja forte), sempre com ícone + palavra, nunca só cor.
  Estados: feito (verde), não deu (vermelho), duvidoso/confirmar (amarelo),
  pendente (neutro).
- Tipografia: uma sans muito legível com números tabulares. Escala grande:
  endereço da parada 22–26 px, corpo 17–18 px, rótulos ≥ 14 px.
- Botões: primário 64 px de altura, largura total, na parte de baixo da tela;
  secundário 56 px; espaço mínimo 12 px entre botões. Raio médio, sem exagero.
- Espaçamento 8 pt. Sombras discretas.
Entregue: tokens, botões (primário, secundário, perigo, só texto) com estados
(normal, pressionado, desabilitado, carregando), chip Entrega/Coleta, cartão de
parada (pendente, atual, feita, não deu, duvidosa), barra de progresso do dia,
folha inferior (bottom sheet), faixa de aviso "sem sinal", campo de texto grande.
Elemento-assinatura: a "linha" — um traço contínuo que liga as paradas numeradas
(no mapa e na lista lateral), que vai se preenchendo conforme o dia avança.
```

## B · Três direções para a tela mais importante ("Em rota")
```
OBJETIVO: tela "Em rota — parada atual" do app Minha Linha. É a tela que o motorista
mais vê no dia. Em 5 segundos ele precisa saber: para onde vai, se é entrega ou
coleta, e o que tocar.
LAYOUT: celular 390×844, uma mão, polegar.
CONTEÚDO (exemplo, marque "exemplo"):
- Topo: "Parada 7 de 20" + barra de progresso + "3 coletas faltando".
- Cartão grande: chip COLETA · "Distribuidora São Jorge" · "Rua Rio Grande do Sul, 1450"
  · "Vila Alta · Lins" · observação "2 volumes · falar com Márcia".
- Botão primário enorme: "Abrir no Waze".
- Dois botões grandes lado a lado: "Feito ✓" (verde) e "Não deu" (vermelho, contorno).
- Link pequeno: "Pular por agora". Ícone de mapa para ver a linha inteira.
PÚBLICO: motorista de 50 anos, sol na tela, com pressa.
SISTEMA: use só os tokens do design system.
RESTRIÇÕES: alvos ≥ 56 px; contraste AA (ideal 7:1); nada só por cor; nada
dependente de hover; sem menu hambúrguer.
Entregue 3 direções distintas (ex.: cartão-herói / lista com atual expandida /
mapa no topo + cartão) e explique em 2 linhas o que muda e o risco de cada uma
para um motorista com 5 s de atenção.
```

## C · Todas as telas (na direção escolhida)
Peça em 3 mensagens para não estourar o limite:
```
Na direção [X], desenhe as telas a seguir em 390×844, com copy real em português
do motorista ("Montar minha linha", "Não deu", "Voltar pra base"):
1. Entrar (usuário + senha, grande, "esqueci a senha → fale com o Senna").
2. Início: saudação, botão gigante "Montar minha linha", linha em andamento
   (se houver) com "Continuar", atalho Histórico e Ajustes.
3. Nova linha: três modos grandes — "Falar a lista" (segurar para falar, como
   áudio do WhatsApp), "Tirar foto do papel", "Colar ou digitar". Exemplo de fala
   no estado vazio.
4. Lendo a lista: progresso honesto ("Achei 12 paradas…"), cartões aparecendo.
```
```
5. Conferir paradas: lista de cartões (tipo, cliente, endereço, cidade, obs.);
   2 cartões amarelos "Confirme no mapa"; botão "Adicionar parada"; primário
   "Montar a linha" mostrando "2 para confirmar".
6. Confirmar no mapa: pin arrastável, endereço digitado em cima, "Está aqui".
7. Linha montada: mapa com paradas numeradas ligadas pela "linha"; resumo
   "64 km · 3h10 · 23 km a menos que na ordem do papel"; lista reordenável com
   "fixar como primeira/última"; primário "Iniciar".
```
```
8. Em rota (versão final da direção escolhida) + estado "voltei do Waze:
   chegou na Rua X? [Feito] [Ainda não]".
9. Folha "Não deu": 5 motivos grandes + "Desfazer".
10. Nova parada no meio do dia: falar endereço → "Melhor encaixe: entre a 9 e a 10
    (+2 km)" → [Encaixar] [Deixar pro fim].
11. Fim do dia: 18 feitas · 2 não deu (motivos) · km · tempo; "Mandar resumo
    no WhatsApp"; "Voltar pra base".
12. Histórico (lista de dias) e detalhe de um dia.
13. Ajustes: app de navegação (Waze/Maps), endereço da base, começar do GPS ou da
    base, tema claro/escuro/automático.
Inclua estados: vazio, carregando, erro com ação, sem internet, permissão de
GPS/microfone negada (com instrução de como liberar).
```

## D · Refinos (um por mensagem, até 3 rodadas por tela)
- `Na tela Em rota, o endereço precisa ser lido em 1 segundo: aumente e reduza o resto. Não mude mais nada.`
- `Simule sol forte: aumente contraste de bordas e textos secundários.`
- `Mostre a mesma tela com fonte do sistema em 130%. Nada pode quebrar.`

## E · Protótipo clicável para o teste com o motorista-piloto
```
Ligue as telas 2 → 3 → 4 → 5 → 7 → 8 → 9 → 11 num protótipo clicável no celular,
com dados de exemplo de 6 paradas em Lins. Sem lógica real; só navegação.
```
Rode o teste dos 5 segundos e a tarefa "monte a linha" (UX-E-USABILIDADE §6). Volte aqui com as hesitações antes do handoff.

## F · Handoff
Exporte o pacote. No Claude Code:
```
Leia o handoff em [caminho]. Extraia os tokens para docs/_projeto/DESIGN.md (máx. 60
linhas) seguindo docs/_projeto/UX-E-USABILIDADE.md §2, e liste os componentes.
Não escreva código de tela ainda.
```

## Rubrica de escolha (0–2 cada)
Ação clara em 5 s · lê no sol · polegar alcança tudo · Entrega/Coleta inconfundíveis · fala a língua do motorista · nada só por cor · consistência · viável em Tailwind/shadcn · leve (sem efeitos pesados) · **o motorista-piloto entendeu sem explicação** (peso 2×).

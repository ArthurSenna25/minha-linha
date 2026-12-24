# PLANO-MESTRE — Minha Linha

> ⚠ **24/12/2026 (ADR-008): não há mais cálculo de "melhor ordem".** A linha segue a ordem da lista (ordem de carregamento). Onde este plano fala em otimizar ou montar a melhor ordem (F5 e afins), vale a ADR-008.

> Planejamento feito em 09/12/2026 com base no seu relato, no docs-kit v5, no APRENDIZADOS-VIBE-CODE e em pesquisa atual (fontes no fim).
> Tags: **[fato]** conferido em fonte nesta data · **[premissa]** assumido, confirmar na Fase 0 · **[hipótese]** a medir.
> "Linha" é como o motorista-piloto chama a rota do dia. O produto usa a palavra dele.
> Nome: **Minha Linha** (escolhido em 09/12/2026 no lugar de "Boa Linha", que era expressão comum e parecida com o roteirizador "Rota Boa"; mantém a palavra "linha" do motorista). Falta conferir INPI, registro.br e CNPJ antes de investir na marca.

> ## ⛔ REGRA MÁXIMA DO PROJETO
> **SEMPRE GRATUITO. Sem cartão, sem plano pago, nenhuma chance de cobrança.** Se qualquer serviço, conta ou passo pedir cartão, upgrade ou pré-pagamento: **parar e perguntar ao dono.** Por isso o Google Maps saiu em 09/12/2026 (pedia cartão e pré-pagamento de ~R$ 170) e entrou o Geoapify grátis (ADR-007).

---

## 1. O problema, em uma frase

O motorista recebe uma lista de entregas e coletas espalhadas por uma ou mais cidades e **gasta tempo e quilômetros decidindo a ordem na cabeça e digitando endereço por endereço no Waze/Maps**, sem conhecer todas as ruas.

### O que o produto faz (o núcleo que nunca é cortado)
```
lista do dia (voz | foto do papel | texto)
  → IA separa as paradas (entrega/coleta + endereço + observação)
  → motorista confere (endereço duvidoso pede confirmação no mapa)
  → sistema monta a melhor ordem (a "linha" do dia)
  → modo rota: 1 toque abre a próxima parada no Waze ou Maps
  → "Feito" / "Não deu" → abre a próxima → barra de progresso
  → resumo do dia
```
Essa cadeia é a **válvula de escopo** (docs/00 §9): todo o resto é descartável se o prazo apertar.

### Três ajustes de engenharia na sua ideia (importantes)

1. **Não recalcular a rota a cada parada concluída.** O Waze e o Maps já traçam o caminho a partir de onde o caminhão está, então basta abrir *só a próxima parada*. Recalcular a ordem inteira toda vez faz as paradas "pularem de lugar" e confunde o motorista. Recalculamos **só em eventos**: parada pulada, parada nova no meio do dia (coleta que a base liga pedindo), ou toque em "Recalcular daqui".
2. **Abrir uma parada por vez no app de navegação é a escolha certa, e é obrigatória.** O link do Google Maps aceita no máximo 3 pontos intermediários quando aberto pelo navegador do celular (9 em outros casos), e o Waze só aceita um destino por link. **[fato]** Montar uma linha de 20 paradas dentro do Maps não é viável; abrir uma de cada vez é.
3. **O fim da linha é a base (transportadora regional de Lins), não a última parada.** As coletas voltam para o depósito, então o ponto final fixo é natural e simplifica a otimização. **[premissa]**

---

## 2. Triagem (formato do docs/00)

```
TRIAGEM
Nível: N2 com IA no produto (regras de 05 §8 e 08 §7) — há banco, login de
  poucos usuários, APIs pagas por uso e IA extraindo dados. Sem pagamento,
  sem multi-empresa: não é N3 ainda.
Entrega: PWA mobile-first que (1) recebe a lista por voz/foto/texto,
  (2) extrai e geocodifica as paradas com revisão, (3) otimiza a ordem,
  (4) conduz a execução parada a parada via Waze/Maps, (5) fecha o dia com resumo.
Fora de escopo: app nativo, painel de gestor, multi-empresa, cobrança,
  rastreamento ao vivo, assinatura do recebedor, foto de canhoto, integração
  com o sistema da transportadora, navegação própria, modo offline completo.
Stack: Next.js 16 + TS + Tailwind v4 + shadcn (só o usado) + PWA (manifest) ·
  Supabase (Postgres) + Drizzle · Better Auth (usuário + senha, contas criadas pelo admin) ·
  Vercel AI SDK + Gemini Flash (camada GRATUITA na fase de testes) · Geoapify Free
  (Geocoding, Route Matrix, tiles com MapLibre; sem cartão) + otimização no nosso código ·
  Upstash Ratelimit · Vercel.
Docs que vou ler: 02, 03, 05, 07, 08, 09 (por gatilho).
Fases: F0 validação sem código → F1 design → F2 base → F3 entrada+IA →
  F4 endereços+mapa → F5 otimização → F6 modo rota → F7 fim do dia →
  F8 hardening+QA → F9 piloto.
Premissas: ver §10.
O que subiria o nível: segundo motorista de outra empresa (multi-tenant),
  painel do gestor, cobrança, dados de pessoa física em volume → N3.
Estimativa: 12–20 janelas de 5 h do Claude Code (indicativa; meça na F2).
```

---

## 3. Pesquisa: o que já existe e onde estamos

| Solução | O que faz | Por que não basta para o motorista-piloto |
|---|---|---|
| **Spoke** (antigo Circuit Route Planner) | Otimiza rota multi-paradas; tem entrada por voz e câmera nos planos pagos | Plano grátis limitado a 10 paradas por rota; pago em dólar; genérico (não entende "coleta x entrega" do jeito de transportadora). **[fato]** |
| Upper, Route4Me, RouteXL | Planejadores de rota | Pagos, em inglês, pensados para despachante, não para o motorista |
| Senior Gestão de Entregas, TOTVS Coleta e Entrega, maxMotorista | Apps de motorista ligados ao TMS da empresa | Exigem contratação pela transportadora; a rota vem pronta do sistema |
| Waze / Google Maps | Navegação | Não otimizam a ordem de 20 paradas, e digitar cada endereço é o tempo perdido |

**Leitura honesta:** o concorrente direto é o Spoke. Nosso diferencial tem que ser: **português, entender o papel/voz do motorista brasileiro, coleta+entrega misturadas, base fixa, zero curva de aprendizado e preço em real.** A Fase 0 inclui o motorista-piloto testar o Spoke grátis por 1 dia: se ele amar e o limite de 10 paradas não incomodar, aprendemos o que copiar e onde ser melhor; se ele travar, aprendemos onde está a dor real.

---

## 4. Decisões de arquitetura (resumo; detalhes em ADRS.md)

| Decisão | Escolha | Por quê | Alternativa guardada |
|---|---|---|---|
| Plataforma | **PWA mobile-first** (Next.js) | Um código para Android e iPhone, link direto, sem loja. Precisamos só de GPS (web tem), abrir links (web tem) e microfone/câmera (web tem) | Expo (React Native) se precisar de GPS em segundo plano, chegada automática por geofence ou Android Auto |
| Mapas, endereços e rota | **Geoapify plano Free** (dados OpenStreetMap): Geocoding, Route Matrix/Routing, tiles de mapa com MapLibre (ADR-007) | **Sem cartão e sem cobrança automática** (3.000 créditos/dia; acima disso eles avisam, não cobram) **[fato]**. O Google Maps foi **descartado**: exigiu cartão e pré-pagamento de ~R$ 170, o que viola a regra máxima. Spike de 09/12 com 10 endereços públicos de Lins: 6 com número, 2 só rua, 2 centro de cidade **[fato]**; qualidade nos 30 endereços reais **[hipótese]** | OpenRouteService (chave grátis) para matriz/rota; Nominatim como 2ª geocodificação **[hipótese: limites não conferidos]** |
| Otimização | **Nosso código: vizinho mais próximo + 2-opt** sobre a matriz de distâncias/tempos, atrás de `otimizar()` em `lib/rota/` | Grátis, sem limite de paradas, roda em milissegundos para 25 paradas; custo é só a matriz (26×26 ≈ 260 créditos) **[fato: tabela de créditos]** · fonte da matriz (Geoapify ou ORS) **[hipótese, decidir na F5]** | **Route Planner do Geoapify** (27 locais ≈ 270 créditos; entende coleta/entrega e janelas) ou ORS/VROOM, como 2ª implementação do adaptador |
| Entrada por voz | **Gravar áudio (MediaRecorder) → Gemini** | O reconhecimento de voz do navegador é inconsistente em app instalado no iPhone (fontes divergem) **[fato]**; mandar o áudio para o modelo resolve e já sai estruturado | Ditado do próprio teclado do celular no campo de texto (grátis, funciona sempre: é o plano B) |
| Extração | **1 modelo multimodal (texto/áudio/foto → JSON validado por Zod), camada grátis do Gemini** | Uma chamada faz transcrição + separação + classificação, a custo zero. A IA **só extrai**; quem calcula a ordem é o `otimizar()` (docs/05 §8) | Cloudflare Workers AI (grátis sem cartão: 10.000 "neurons"/dia, Whisper para áudio) se a privacidade da camada grátis do Gemini virar problema |
| Custo | **Zero garantido: só serviços sem cartão** | Nenhuma conta com cartão + contador diário de créditos no nosso banco + chave de IA em projeto sem faturamento (§7) | — |
| Login | **Better Auth, usuário + senha simples; conta criada pelo admin** | 1 a 15 motoristas conhecidos; nada de e-mail/SMS para configurar | Link mágico por WhatsApp no futuro |
| Dados | **Supabase (Postgres) + Drizzle** | Já dominado; histórico e retomada da linha | — |

---

## 5. Experiência do motorista (princípios que guiam o design)

1. **Usado com o caminhão parado.** O CTB proíbe manusear o celular dirigindo. Telas pensadas para 5 segundos de atenção: um botão gigante por tela, nada de digitar no meio da rota.
2. **Sol forte e mão ocupada:** tema claro de alto contraste como padrão, botões de no mínimo 56 px, ações na metade de baixo (polegar), texto do endereço ≥ 20 px.
3. **Entrega e Coleta sempre com cor + ícone + palavra** (nunca só cor).
4. **Nunca perder o estado.** Ao abrir o Waze, o sistema do celular pode fechar o app em segundo plano. Toda ação é salva na hora (localmente e no servidor); ao voltar, o app reabre exatamente na parada atual.
5. **Endereço duvidoso nunca passa calado.** Se a geocodificação devolveu um ponto aproximado (centro da rua, centro da cidade), a parada fica amarela e pede "confirme no mapa".
6. **Provar valor na tela:** depois de montar a linha, mostrar "na ordem que você digitou: 87 km · na Minha Linha: 64 km". É o argumento de venda e a métrica de validação.

### Telas (13) — vão para o Claude Design
1 Entrar · 2 Início (hoje) · 3 Nova linha: Falar / Foto / Digitar · 4 Lendo a lista (IA) · 5 Conferir paradas · 6 Confirmar ponto no mapa · 7 Linha montada (mapa + lista + economia) · 8 Em rota: parada atual · 9 "Não deu" (motivos) · 10 Nova parada no meio do dia · 11 Fim do dia · 12 Histórico · 13 Ajustes (Waze ou Maps, ponto de partida, base).
Estados obrigatórios: vazio, carregando, erro, sem internet, GPS/microfone/câmera negados.

---

## 6. Modelo de dados (rascunho para a F2)

```
usuario            (Better Auth)  + app_navegacao (waze|maps), base_lat/lng, base_endereco
linha              id, usuario_id, data, status (rascunho|montada|em_rota|encerrada),
                   origem_lat/lng, destino_lat/lng, km_ordem_original, km_otimizada,
                   min_ordem_original, min_otimizada, criada_em, encerrada_em
parada             id, linha_id, tipo (entrega|coleta), texto_original, cliente,
                   endereco_formatado, cidade, place_id, lat, lng,
                   qualidade_geo (exata|aproximada|confirmada_manual),
                   observacao, ordem, status (pendente|feita|nao_deu|pulada),
                   motivo_nao_deu, concluida_em
evento             id, linha_id, parada_id?, tipo, payload jsonb, criado_em   (trilha de auditoria)
endereco_salvo     id, usuario_id, apelido/cliente, texto_normalizado, place_id,
                   lat, lng (só quando confirmados pelo motorista)   (agenda de clientes recorrentes)
```
Regras: migração aplicada **antes** do código que depende dela, com rollback testado (aprendizado 0008). Áudio e foto **não são guardados** (docs/05 §8). Paradas com dado de pessoa física: retenção de 90 dias **[premissa]**, depois anonimizar.

---

## 7. Custo ZERO na fase de testes (regra do projeto) **[fato + cálculo]**

**Regra:** até a venda ou a escala, nenhum serviço pode gerar cobrança. Não basta "estimar que fica no grátis": o custo zero tem que ser **garantido por trava técnica**, de modo que, se algo sair do controle, o serviço pare de responder em vez de cobrar.

| Serviço | Como fica em R$ 0 | Trava que garante | O que acontece se estourar |
|---|---|---|---|
| **Geoapify** (Geocoding, Route Matrix/Routing, tiles) | Plano **Free sem cartão**: 3.000 créditos/dia, até 5 req/s **[fato]** | **Não existe cartão cadastrado** (não há como cobrar) + **contador diário de créditos no nosso banco** que corta em ~2.000/dia **[hipótese: valor do corte a ajustar]**. O limite do Geoapify é "soft" (avisam e pedem upgrade; podem bloquear se ignorarmos), então a trava real é a nossa | O app mostra "limite do dia atingido" e o motorista segue pelo modo manual (digitar no Waze) |
| **IA (Gemini)** | Camada **gratuita** da API | Chave criada num **projeto Google SEM faturamento** (não existe como cobrar) | Erro de limite; o app oferece colar/digitar e o motorista confere à mão |
| **Hospedagem** | Vercel Hobby (uso pessoal, não comercial) | Plano grátis não cobra; sem domínio próprio (usa `.vercel.app`) | Limite do plano; irrelevante para 1–15 usuários |
| **Banco** | Supabase Free | Plano grátis | Projeto pausa após ~7 dias sem uso (reativar no painel) |
| **Rate limit** | Upstash free | Plano grátis | — |
| **Domínio, e-mail, SMS** | Não usa | Login por usuário+senha criado por você | — |

**Por que não Google Maps (09/12/2026):** ao configurar, o Google exigiu conta de faturamento com cartão e pré-pagamento de cerca de R$ 170. Isso viola a regra máxima, então foi **descartado** (ADR-007). O projeto vazio `minha-linha-mapas` no Google Cloud ficou sem faturamento e pode ser excluído. O preço da troca: os dados do OpenStreetMap têm menos números de casa no interior, por isso o pin arrastável e a agenda de endereços confirmados importam mais.

**Volume previsto (créditos Geoapify por dia, 1 motorista):** ~25 geocodificações (25) + ~3 matrizes 26×26 para montar/recalcular (~780) + mapa (~15 telas × ~20 tiles × 0,25 ≈ 75) ≈ **900 créditos/dia, 30% do grátis** **[hipótese: cálculo com a tabela de créditos de 09/12; medir no piloto]**. Com 15 motoristas **não cabe** no grátis só com matriz do Geoapify: antes de colegas usarem, medir e decidir entre matriz do OpenRouteService (grátis, limites a conferir), cache de distâncias e agenda de clientes recorrentes (endereço confirmado não chama a API de novo).

**Preço do zero na IA gratuita:** na camada grátis do Gemini, o conteúdo enviado **é usado pelo Google para melhorar produtos**. Mitigação na fase de testes: (1) consentimento do motorista-piloto, (2) a IA recebe só o texto da lista, nunca a localização dele nem dados da conta, (3) nada de áudio/foto guardado por nós, (4) antes de colegas usarem ou de vender, migrar para camada paga ou Cloudflare Workers AI (ADR-004). Isso vira item obrigatório do checklist de venda.

**Quando vender/escalar** (fora desta fase, e só com aprovação explícita do dono): camada paga da IA, Vercel Pro, plano pago de mapas, domínio, e rever cotas.

---

## 8. Roadmap por fases (cada uma com critério de pronto)

| Fase | O quê | Pronto quando | Sessões |
|---|---|---|---|
| **F0 Validação (sem código)** | Entrevista com o motorista-piloto, foto de um papel real (dados borrados), registro de 1 dia real, teste do Spoke, **spike**: 30 endereços reais no Geocoding do Geoapify (`spike/geoapify/`, fora do git) + 3 listas reais na IA | ≥ 90% dos endereços certos sem correção **e** a IA separa ≥ 95% das paradas certas. Se falhar, repensar antes de codar | 1 (chat) |
| **F1 Design** | Design system + 13 telas no Claude Design, 3 direções, aprovação sua e do motorista-piloto | O motorista-piloto entende a tela "Em rota" sem explicação | — |
| **F2 Base** | Scaffold, PWA instalável, Better Auth, schema + migração, deploy | Instala no celular do motorista-piloto, loga, vê "Início" em produção | 1–2 |
| **F3 Entrada + IA** | Voz, foto, texto → rota `/api/extrair` → tela de conferência editável | 3 listas reais viram paradas corretas; erros de IA tratados | 2 |
| **F4 Endereços + mapa** | Geocodificação Geoapify com filtro BR e viés para a base (sem restringir a Lins: entregas em várias cidades), cidade vinda do texto, qualidade, pin arrastável, agenda de endereços | Parada duvidosa aparece amarela; corrigir no mapa salva | 2 |
| **F5 Otimização** | Adaptador `otimizar()` (matriz de distâncias/tempos + vizinho mais próximo + 2-opt, testado com casos pequenos de resposta conhecida), comparação com a ordem original, mapa numerado, fixar primeira/última, reordenar à mão | Linha real de 20 paradas montada em < 10 s com km/tempo | 1–2 |
| **F6 Modo rota** | Parada atual, links Waze/Maps, Feito / Não deu / Pular, progresso, retomada após fechar o app, parada nova no meio do dia, recalcular daqui | Teste de campo: 1 dia inteiro sem perder estado | 2–3 |
| **F7 Fim do dia** | Resumo, compartilhar no WhatsApp (texto), histórico | Resumo bate com o que aconteceu | 1 |
| **F8 Hardening + QA** | Rate limit, cotas, CSP Report-Only, headers, LGPD, Vitest + Playwright, iPhone/Android reais | Checklist N2 do docs/09 + 08 | 2 |
| **F9 Piloto** | 2 semanas com o motorista-piloto, depois 2–3 colegas | Métricas da §9 medidas | — |

Gate por recurso: cada extra (ex.: voz) só fica se passar no celular real do motorista-piloto.

---

## 9. Como saber se deu certo (métricas do piloto)

| Métrica | Como medir | Meta inicial |
|---|---|---|
| Tempo para montar a linha | cronômetro no app (abriu "Nova linha" → tocou "Iniciar") vs. o tempo que ele leva hoje (F0) | < 3 min **[hipótese]** |
| Economia estimada | km/tempo da ordem digitada vs. otimizada (mesma matriz de distâncias) | ≥ 10% **[hipótese]** |
| Paradas por dia | histórico antes/depois (relato dele + app) | subir, sem meta fixa |
| Endereços corrigidos à mão | % de paradas com `confirmada_manual` | < 10% |
| Uso real | dias úteis em que ele usou | 8 de 10 na primeira quinzena |

---

## 10. Premissas (confirmar na Fase 0)

1. Ele recebe a lista em **papel impresso** (manifesto/romaneio) e às vezes por app/WhatsApp.
2. 10 a 25 paradas por dia, em **várias cidades da região** (não só Lins; informação do dono em 09/12/2026). Quantas cidades e a que distância: **[premissa a confirmar]**. Por isso a geocodificação usa só filtro de país (BR) e **viés** para a base, nunca retângulo restrito a Lins; a cidade de cada parada vem do texto do endereço (extraída pela IA).
3. Sai da base da transportadora em Lins e volta para ela.
4. Tem 4G na maior parte do trajeto.
5. Não há janela de horário rígida na maioria das paradas (comércio fecha às 18h).
6. Caminhão de porte que circula nas ruas normais (Waze/Maps de carro servem para navegar).
7. Ele aceita usar um app pessoal com dados da lista **e a empresa não proíbe** (ver risco R1).

---

## 11. Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | transportadora proibir usar app de terceiro com dados de clientes | média | alto | Perguntar ao supervisor **antes** do piloto com colegas; minimizar dados; nunca guardar foto/áudio; transformar em proposta para a unidade (vira cliente B2B) |
| R2 | Endereços do interior mal geocodificados (zona rural, rodovia km, distrito industrial, cidades pequenas da região) | média | alto | Spike na F0; pin arrastável; agenda de endereços confirmados; viés para a base (sem restringir a uma cidade) |
| R3 | IA errar o tipo (entrega/coleta) ou trocar números | média | médio | Tela de conferência obrigatória; nada vai para a rota sem o "confirmar"; perguntas de ouro com listas reais |
| R4 | App perder o estado ao trocar para o Waze | alta no iPhone | alto | Salvar a cada ação; retomar pela parada atual; teste de campo na F6 |
| R5 | Muitas paradas ou janelas de horário | baixa–média | médio | 2-opt próprio não tem limite de paradas; para janelas, 2ª implementação do adaptador (Route Planner do Geoapify ou VROOM) |
| R6 | Custo de API disparar (abuso ou bug em loop) | baixa | alto | **Impossível por desenho:** nenhum serviço tem cartão cadastrado (Geoapify Free, IA sem faturamento); contador diário nosso corta antes do limite; rate limit; chaves restritas |
| R9 | Bater o limite diário de créditos no meio do dia (ou o Geoapify bloquear a conta por excesso repetido) | baixa com 1 motorista; **alta com 15** | médio | Contador diário no banco cortando em ~2.000 créditos; modo manual sempre disponível; matriz/cache de distâncias revistos antes de colegas usarem |
| R11 | Geoapify (dados OpenStreetMap) achar menos números de casa no interior que o Google | média | alto | Spike com 30 endereços reais (já existe `spike/geoapify/`); pin arrastável; agenda de endereços confirmados; 2ª fonte de geocodificação atrás de adaptador |
| R10 | Camada grátis da IA usa os dados enviados | certa | médio | Consentimento do motorista-piloto; enviar só o texto da lista; migrar antes de colegas/venda |
| R7 | Rota de carro passar onde caminhão não pode | baixa (urbano) | médio | A navegação é do Waze/Maps do motorista; registrar ocorrências; avaliar roteamento de veículo grande no futuro |
| R8 | Escopo crescer (painel do gestor, rastreamento) | alta | médio | Backlog; só depois do piloto |

---

## 12. Do MVP ao "produto muito foda" (só depois do piloto)

- **v1 (motorista individual):** o MVP acima, grátis para o motorista-piloto e colegas, aprendendo.
- **v2 (equipe de uma unidade):** painel simples do líder (quem fez o quê), janelas de horário (Route Planner do Geoapify ou VROOM), foto do canhoto.
- **v3 (B2B transportadoras regionais):** multi-empresa (N3/N4), integração com TMS, cobrança por motorista/mês.
- Caminho alternativo B2C: motoristas autônomos/agregados com freemium (concorre direto com o Spoke).
Decidir pelo que o piloto provar, não agora.

---

## Fontes (consultadas em 09/12/2026)
- Google Maps URLs — limite de waypoints em navegador móvel: developers.google.com/maps/documentation/urls/quick-reference
- Waze Deep Links: developers.google.com/waze/deeplinks
- Geoapify, plano Free (3.000 créditos/dia, 5 req/s, sem cartão, limites "soft", atribuição): geoapify.com/pricing
- Geoapify, créditos por API (Geocoding, Routing, Matrix, Route Planner, tiles): geoapify.com/pricing-details
- Geoapify Geocoding API (filter, bias, rank.confidence, match_type, result_type): apidocs.geoapify.com/docs/geocoding/
- (descartado em 09/12/2026) Google Maps Platform: exigiu cartão e pré-pagamento; links antigos no histórico do git
- OpenRouteService (limite 50 locais/3 veículos): ask.openrouteservice.org/t/has-optimization-api-limit-changed/1936
- Spoke/Circuit (10 paradas grátis): help.getcircuit.com/en/articles/3950045-price-and-plans
- Web Speech em iOS/PWA: caniuse.com/speech-recognition; whatpwacando.today/speech-recognition
- Wake Lock em PWA iOS (corrigido no 18.4): progressier.com/pwa-capabilities/screen-wake-lock
- Gemini API (camada grátis usa os dados para melhorar produtos): ai.google.dev/gemini-api/docs/pricing

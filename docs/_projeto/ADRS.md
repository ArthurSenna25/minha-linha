# ADRs — Minha Linha

# ADR-001 · PWA (Next.js) em vez de app nativo
Data: 09/12/2026 · Status: proposta
**Contexto:** 1–15 motoristas, Android e iPhone, sem loja, entrega rápida. Precisa de GPS no momento do uso, microfone, câmera e abrir Waze/Maps.
**Alternativas:** 1) PWA Next.js 2) Expo/React Native 3) Flutter
**Critérios:** tempo de entrega, stack dominada, um código só, custo zero de loja, risco iOS.
**Decisão:** PWA — todas as capacidades necessárias existem no navegador com HTTPS, e a stack é a que o time domina.
**Consequências:** sem GPS em segundo plano, sem chegada automática, estado pode ser descartado pelo iOS ao trocar de app (mitigado por persistência imediata).
**Gatilho para revisitar:** pedido de chegada automática/geofence, Android Auto/CarPlay, ou falhas recorrentes de retomada no iPhone.

# ADR-002 · Google Maps Platform para endereço, rota e mapa
Data: 09/12/2026 · Status: proposta
**Contexto:** o maior risco é achar o endereço certo no interior de SP. Os termos do Google proíbem usar resultado do Geocoding com mapa não-Google.
**Alternativas:** 1) Google (Geocoding + Routes + Maps JS) 2) OpenStreetMap (Nominatim + ORS/VROOM + MapLibre) 3) Mapbox/HERE
**Critérios:** qualidade de endereço BR, custo no volume do MVP, conformidade de termos, simplicidade.
**Decisão:** Google inteiro — melhor cobertura esperada e custo zero dentro das franquias para até 15 motoristas.
**Consequências:** dependência de um fornecedor; atribuição Google obrigatória; cache limitado pelos termos (guardar `place_id`; coordenada confirmada pelo motorista é dado dele).
**Gatilho para revisitar:** spike da F0 com < 90% de acerto, ou custo > US$ 20/mês.

# ADR-003 · Otimização com `computeRoutes` + `optimizeWaypointOrder` (atrás de um adaptador)
Data: 09/12/2026 · Status: proposta
**Contexto:** 10–25 paradas/dia, base fixa no fim, sem janelas rígidas (premissa).
**Alternativas:** 1) Routes API com otimização (por requisição, ≤ 25 intermediárias) 2) Route Optimization API (por parada, janelas de horário, coleta/entrega) 3) Heurística própria com matriz de distâncias
**Decisão:** 1, atrás da interface `otimizar(paradas, origem, destino) → ordem + km + min` em `lib/rota/`, para trocar por 2 sem mexer nas telas.
**Consequências:** não respeita janela de horário; acima de 25 paradas exige dividir ou a opção 2.
**Gatilho para revisitar:** F0 mostrar > 25 paradas ou horários rígidos; política "coletas à tarde".

# ADR-004 · Extração por modelo multimodal com saída estruturada
Data: 09/12/2026 · Status: proposta
**Contexto:** entrada por voz, foto do papel ou texto; precisa virar lista de paradas confiável. Reconhecimento de voz do navegador é inconsistente em PWA no iPhone.
**Alternativas:** 1) Gemini Flash (áudio/imagem/texto → JSON com Zod) via Vercel AI SDK 2) Web Speech API + parser 3) Whisper + LLM em duas chamadas
**Decisão:** 1, na **camada gratuita** (regra de custo zero da fase de testes), com a chave criada em projeto Google **sem faturamento**, modelo Flash atual com cota grátis conferido no dia. A IA só extrai; nunca decide a ordem.
**Consequências:** custo zero; na camada grátis o conteúdo enviado é usado pelo Google para melhorar produtos (aceito só com consentimento do usuário de teste e enviando apenas o texto da lista); limites de requisições por dia; precisa de "perguntas de ouro" para regressão. Provedor isolado em `lib/ia/extrair.ts` para troca rápida.
**Gatilho para revisitar:** antes de colegas usarem ou de vender → camada paga ou Cloudflare Workers AI (grátis sem cartão, Whisper + LLM; conferir política de dados e qualidade em pt-BR); acerto < 95% nas listas de ouro.

# ADR-005 · Custo zero garantido por trava técnica (fase de testes)
Data: 09/12/2026 · Status: proposta
**Contexto:** regra do dono: nenhuma cobrança até vender ou escalar.
**Alternativas:** 1) Serviços com franquia + travas que bloqueiam acima da franquia 2) Só serviços sem cartão (OpenStreetMap, Cloudflare) 3) Confiar em alerta de orçamento
**Decisão:** 1 — cotas diárias do Google Maps abaixo da franquia mensal; IA em projeto sem faturamento; Vercel Hobby, Supabase Free, Upstash free; sem domínio próprio. Alerta de orçamento só avisa, não bloqueia, então não é trava.
**Consequências:** exige cartão cadastrado no Google Cloud (nada cobrado dentro das cotas); ao bater a cota o recurso para e o app cai no modo manual; precisa de contador de uso.
**Gatilho para revisitar:** venda, mais de 15 motoristas, ou cota batida mais de 2× por mês.

# ADR-006 · Banco no Supabase (Postgres) em vez do Neon
Data: 09/12/2026 · Status: aceita (decisão do dono)
**Contexto:** precisamos de Postgres grátis para contas, linhas e paradas; o dono prefere o Supabase.
**Alternativas:** 1) Supabase Free (só o Postgres) 2) Neon Free
**Decisão:** 1 — projeto `minha-linha` em São Paulo, acesso pelo pooler (transaction, 6543) com Drizzle (`prepare: false`). Better Auth continua cuidando do login; não usamos Supabase Auth nem a API REST nesta fase.
**Consequências:** região perto do motorista; projeto grátis pausa após ~7 dias sem uso (reativar no painel); teste em projeto ou schema separado. Os 8 nomes do `.env.example` não mudam.
**Gatilho para revisitar:** pausas atrapalhando o piloto, ou limite do plano grátis atingido.

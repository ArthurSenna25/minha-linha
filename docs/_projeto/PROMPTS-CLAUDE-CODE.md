# Prompts para o Claude Code — Minha Linha

Regras: 1 fase = 1 sessão (ou 2, se indicado). Plan mode no início de cada fase com Opus em esforço alto; construção com Sonnet. Parar em ~70% da janela, commit + PROGRESS.md. Teste no celular real do motorista-piloto nas fases F3, F6 e F8.

## Prompt mestre (1ª sessão, plan mode)
```
Projeto novo: Minha Linha. Leia APENAS docs/00-TRIAGEM-E-PROFUNDIDADE.md e
docs/_projeto/PLANO-MESTRE.md §1–2. A triagem já foi feita (N2 + IA) e está em
PLANO-MESTRE §2: confirme ou aponte divergências em ≤ 10 linhas e espere meu OK.
Depois, leia docs/_projeto/PRODUCT.md, ADRS.md, UX-E-USABILIDADE.md e DESIGN.md
e proponha o plano de execução da F2 (só ela), com critério de pronto e
estimativa. Não escreva código antes do meu OK. Não instale nada além do nível.
Usabilidade é requisito central: toda tela segue UX-E-USABILIDADE §2.
```

## F2 · Base (1–2 sessões)
```
FASE: F2 Base.
OBJETIVO: PWA instalável em produção com login e banco prontos.
CONTEXTO: @docs/_projeto/PROGRESS.md @docs/_projeto/DESIGN.md @docs/_projeto/PLANO-MESTRE.md §6
FAÇA: create-next-app (TS strict, Tailwind v4, App Router) · leia AGENTS.md e
node_modules/next/dist/docs antes de gerar código · shadcn init (só componentes
usados) · tokens do DESIGN.md no @theme · fonte via next/font · app/manifest.ts
(standalone, ícones 192/512, cor do tema) · Supabase (Postgres, pooler) + Drizzle com o schema da §6
(migração aplicada e rollback testado) · Better Auth usuário+senha, sem cadastro
público; script de seed para criar conta · getDb/getAuth lazy · layout mobile com
safe-area · tela Entrar e Início (estado vazio) conforme o design · deploy Vercel.
FORA DE ESCOPO: IA, mapas, otimização, modo rota.
PRONTO QUANDO: tsc/lint/build ok; login funciona em produção; app instalado no
Android e no iPhone (Adicionar à Tela de Início); screenshots 390 e 360 conferidos;
nenhuma rota acessa dados de outro usuário (teste).
AO TERMINAR: liste o que NÃO foi verificado; PROGRESS.md (≤ 15 linhas); commit.
```

## F3 · Entrada + IA (2 sessões)
```
FASE: F3 Entrada e extração.
OBJETIVO: falar, fotografar ou colar a lista e ver as paradas em cartões editáveis.
CONTEXTO: @docs/_projeto/PROGRESS.md @docs/_projeto/UX-E-USABILIDADE.md §3–4 · docs/05 §8 · docs/08 §7
FAÇA: telas Nova linha, Lendo a lista, Conferir paradas · gravação "segurar para
falar" com MediaRecorder (detectar mimeType suportado; iPhone grava audio/mp4) ·
foto: até 3 imagens redesenhadas em canvas (sem EXIF, ≤ 1600 px) · route handler
/api/extrair: autenticado, rate limit Upstash (por usuário), limite de tamanho,
Vercel AI SDK + Gemini Flash (camada GRATUITA, modelo com cota grátis conferido na doc; provedor isolado em lib/ia/extrair.ts) com
generateObject e esquema Zod (tipo, cliente, logradouro, numero, bairro, cidade,
observacao, horario; a cidade é essencial porque as entregas são em várias
cidades da região — se faltar, marcar para o motorista completar) · prompt de sistema em pt-BR com exemplos de fala real ·
áudio e imagem NÃO são salvos · erro de cota/limite → modo manual (colar/digitar) com mensagem clara · registrar a chamada no contador diário · edição/remoção/adição manual de parada · salvar
linha em rascunho.
TESTES: Vitest do esquema e da normalização; 3 listas de ouro (fixtures
anonimizadas) com acerto medido e registrado.
FORA DE ESCOPO: geocodificação, mapa, otimização.
PRONTO QUANDO: as 3 listas reais viram paradas corretas (≥ 95%); erro de IA mostra
mensagem útil e mantém o que já foi digitado; testado no celular do motorista-piloto.
```

## F4 · Endereços + mapa (2 sessões)
```
FASE: F4 Geocodificação e confirmação.
OBJETIVO: cada parada com ponto confiável no mapa; duvidosas pedem confirmação.
REGRA MÁXIMA: sempre gratuito, sem cartão. Se algo pedir cartão/upgrade, PARE e pergunte.
FAÇA: lib/geo/geocodificar.ts no servidor (Geoapify Geocoding API, ADR-007;
GEOAPIFY_API_KEY; filter=countrycode:br e bias=proximity:<base> — NUNCA restringir
por retângulo a Lins: as entregas são em várias cidades da região; a cidade vem do
texto da parada; lang=pt; conferir parâmetros na doc atual; reaproveitar a lógica
de spike/geoapify/geocodificar.mts) · qualidade: result_type building/amenity com
rank.match_type full_match/match_by_building e confidence alta = exata;
street/city/postcode ou confidence baixa = aproximada (amarela) · guardar o
place_id do Geoapify · mapa com MapLibre GL + tiles do Geoapify
(NEXT_PUBLIC_GEOAPIFY_BROWSER_KEY; conferir se o pacote existe e a lib React
recomendada) com pin arrastável; salvar como confirmada_manual · endereco_salvo:
reaproveitar cliente recorrente antes de chamar a API · atribuição "Powered by
Geoapify" + "© OpenStreetMap" visível · contador diário de créditos no banco (corta
antes do limite) → parada fica "sem ponto" e o motorista marca no mapa ou segue pelo
link do Waze por endereço.
FORA DE ESCOPO: otimização.
PRONTO QUANDO: os 30 endereços do spike aparecem certos ou amarelos (nenhum
errado passa verde); corrigir no mapa persiste; contador diário funcionando.
```

## F5 · Otimização (1–2 sessões)
> **Cancelada em 24/12/2026 (ADR-008):** a ordem é a da lista (carregamento do caminhão). Não executar este prompt.
```
FASE: F5 Montar a linha.
FAÇA: lib/rota/otimizar.ts (interface da ADR-007: otimizar(paradas, origem,
destino) → ordem + km + min) com implementação PRÓPRIA: 1 chamada de matriz de
distâncias/tempos (Geoapify Route Matrix, modo drive; conferir custo em créditos
na doc e comparar com OpenRouteService antes de escolher) → vizinho mais próximo
→ 2-opt (origem GPS ou base; destino base; respeitar primeira/última fixadas) ·
km/tempo da ordem original calculados com a MESMA matriz (sem 2ª chamada) · tela
Linha montada: mapa numerado com a "linha", resumo e economia, fixar
primeira/última, reordenar à mão com recálculo local · contador de créditos ·
Vitest: casos pequenos com ótimo conhecido (força bruta ≤ 8 paradas) e matriz mockada.
PRONTO QUANDO: a linha real registrada na F0 é montada em ≤ 10 s e a economia
aparece; reordenar atualiza km/tempo.
```

## F6 · Modo rota (2–3 sessões) — a fase mais importante para UX
```
FASE: F6 Em rota.
FAÇA: máquina de estados pura e testada (pendente → atual → feita | nao_deu |
pulada; desfazer 5 s) · tela Em rota conforme design · links por coordenada:
Waze https://waze.com/ul?ll=LAT,LNG&navigate=yes&utm_source=minha-linha ;
Maps https://www.google.com/maps/dir/?api=1&destination=LAT,LNG&travelmode=driving&dir_action=navigate
· persistência imediata (localStorage + servidor) com fila de reenvio sem sinal
· retomada ao voltar (visibilitychange) com "Chegou na Rua X?" · Wake Lock quando
disponível · folha Não deu · Pular · Nova parada no meio do dia (voz → extrair →
geocodificar → sugerir melhor posição entre as restantes → confirmar) ·
Recalcular daqui · vibração ao concluir.
TESTES: Vitest da máquina de estados e dos links; Playwright do fluxo com APIs mockadas.
PRONTO QUANDO: dia de campo com o motorista-piloto sem perder estado (Android ou iPhone real);
hesitações registradas em PROGRESS.md › Usabilidade.
```

## F7 · Fim do dia (1 sessão)
```
FASE: F7 Fechamento e histórico. Resumo do dia (feitas, não deu com motivos, km e
tempo estimados), compartilhar texto via Web Share API com fallback wa.me,
histórico de dias. PRONTO: resumo bate com os eventos; compartilhar funciona no
Android e no iPhone.
```

## F8 · Hardening + QA (2 sessões)
```
FASE: F8. Siga docs/08 (N2) e docs/09. Checar autorização por dono em TODA rota
(git grep de route handlers e actions) · rate limit em /api/extrair, geocodificar,
otimizar · CUSTO ZERO: nenhuma conta com cartão, contador diário de créditos do Geoapify cortando antes de 3.000, projeto da IA sem faturamento, simular limite estourado (modo manual funciona) · CSP Report-Only, headers ·
política de privacidade curta + retenção 90 dias (job de anonimização) · npm audit
triado · Playwright webkit + chromium em 360/390/430 · teste com fonte 130% ·
iPhone e Android reais · revisão independente (subagente) do diff de auth e APIs.
PRONTO: checklist N2 completo; lista do que não foi verificado.
```

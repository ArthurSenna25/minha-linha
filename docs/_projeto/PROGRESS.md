# PROGRESS — Minha Linha (manter ≤ 40 linhas; o Claude lê só isto ao retomar)

**Nível:** N4 + IA (ADR-011) · **Fase atual:** piloto (ajustes do motorista) · **Atualizado:** 02/01/2027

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

## Design system + Supabase nos docs — 09/12/2026 (branch feat/design-system, sem push)
- Banco = Supabase (ADR-006); docs trocados de Neon para Supabase; .env.example com os mesmos 8 nomes.
- app/tokens.css (light/dark via data-theme) + @theme inline no globals.css; IBM Plex Sans 400–700 via next/font/local.
- components/ui: Button, TypeChip, StopCard, StopNode, DayProgress, OfflineBanner, BottomSheet, TextField, RouteLine (+ minha-linha.css do pacote).
- /design: vitrine interna (noindex, fora da navegação, só exemplos) nos dois temas.
- Testes: 18 Vitest novos (renderToStaticMarkup, sem dependência nova) + e2e/design.spec.ts.
- Diferenças do pacote: StopCard sem onClick no cartão (ações vão como filhos); RouteLine exige `stops` (sem paradas inventadas).
- Verificado no notebook: lint, typecheck, 19 Vitest, build, 16 e2e (chromium+webkit 360/390); screenshot webkit 360 conferido.
- Lição: nome de spacing no @theme vira utilitário (ex.: --spacing-btn gerava ml-btn = margem); evitar nomes que colidam com classes ml-*.
- NÃO verificado: iPhone real, contraste medido com ferramenta, fonte do sistema em 130%.

## F2b Banco + login — 10/12/2026 (branch feat/f2b-banco-login, sem push; migrações aplicadas no Supabase 10/12)
- Drizzle 0.45 + postgres.js (pooler, `prepare: false`, pool único no globalThis); getDb/getAuth lazy (build sem env).
- 11 tabelas, RLS ligado em todas, zero policies, anon/authenticated sem privilégio (0001/0002). Migrações 0000–0002 + `drizzle/rollback/*.down.sql`, testadas: aplica, desfaz, reaplica (PGlite).
- Parada já tem prioridade + janela de horário (motorista monta e muda a ordem). `geo_cache` (global, economiza créditos) e `uso_api` (créditos/dia/usuário) prontos para a trava da F4.
- Better Auth 1.7: usuário+senha (plugin username), cadastro público desligado, sem rota /api/auth; login por server action. Limite NOSSO antes do Better Auth: 5/15 min por usuário, 30 por IP (Upstash; banco se faltar). Cookie HttpOnly, Lax, Secure em https, sessão 30 dias.
- Telas /entrar (erro, carregando, mantém usuário) e /inicio ("Olá"); proxy.ts filtra cookie, página confere sessão no banco. Conta: `pnpm conta:criar -- --usuario x --nome "X"` (senha no terminal).
- Verificado: lint, typecheck, 34 Vitest (inclui Better Auth real em PGlite), build, 36 e2e (login, cookie falso, senha errada, bloqueio; chromium+webkit 360/390, banco PGlite local).
- Lição: servidor PGlite + postgres.js falha com "unnamed prepared statement" → e2e usa DB_TESTE_PGLITE=1 (1 conexão, sem fetch_types).
- Supabase: `pnpm db:migrar` 0 → 11 tabelas, RLS em todas; advisors só com o aviso esperado "RLS sem policy"; anon/authenticated com 0 privilégios.
- NÃO verificado: login real contra o Supabase (falta criar a 1ª conta), iPhone real, produção/Vercel, Upstash real no login, e2e no CI.

## F3 Entrada + IA — 10/12/2026 (branch claude/project-thread-94xp60)
- /linha/nova: falar (MediaRecorder, toque para gravar/parar, até 4 min), foto do papel (até 3, canvas ≤ 1600 px, sem EXIF), colar/digitar, ou digitar parada a parada.
- /api/extrair: sessão → tamanho/formato → 15/h por usuário → trava diária (uso_api, 100/dia, dia do Pacífico) → Gemini por fetch (sem SDK). Áudio/foto não são salvos.
- Modelo: gemini-3.5-flash-lite (reserva 3.1-flash-lite). Flash comum levou 17–41 s; Lite 2–6 s. Esquema com maxItems foi recusado ("too many states").
- Acerto (pnpm ia:avaliar, listas fictícias em lib/ia/ouro): texto 100% (230/230 campos, 3 listas). Áudio TTS fictício (gravado pelo Chromium em webm, m4a, ogg): 98,2% (só "Sete"→"7"). Foto manuscrita simulada: 100% (19/19).
- Conferência: cartões, amarelo quando falta endereço/cidade, editar em folha, tirar com Desfazer 5 s, rascunho no localStorage. Salvar cria/troca a linha de hoje (rascunho); /linha/[id] confere o dono.
- Migração 0003: parada.endereco (endereço conferido; o formatado fica para o mapa na F4).
- Verificado: lint, typecheck, Vitest, build, e2e (chromium+webkit 360/390; IA simulada por page.route).
- NÃO verificado: celular real (Android/iPhone), microfone e câmera reais, áudio de pessoa de verdade com ruído, lista real do motorista-piloto, chave do Gemini na Vercel.

## F4 Endereços + mapa — 14/12/2026 (branch feat/f4-geo-mapa)
- F3 mergeada (PR 2) e no ar em minha-linha.vercel.app (chave do Gemini já na Vercel). O CI estava vermelho: o prerender de /entrar pedia segredo; corrigido (headers() antes de getAuth()).
- /api/geocodificar: dono → agenda do motorista (endereco_salvo) → cache global (geo_cache) → Geoapify (1 crédito, viés por Lins/base, só Brasil). Só rua com número = exata; só rua = aproximada; só cidade/bairro = NÃO vira ponto (nunca pino no centro): motorista marca à mão.
- Trava de cota: reservarCreditos() no uso_api (dia UTC), teto 2.000/dia (GEO_LIMITE_DIA, máx. 2.900); tiles só até 1.500. Estourou: mapa em branco, lista e "Marcar no mapa" seguem.
- Tiles pelo nosso servidor (/api/tiles/z/x/y, exige sessão, 0,25 crédito, cache de 7 dias no aparelho): a chave do Geoapify nunca vai ao navegador, então NEXT_PUBLIC_GEOAPIFY_BROWSER_KEY não é usada.
- MapLibre 6 (1 dependência nova): o worker precisa de URL própria; scripts/copiar-mapa.mjs copia 2 arquivos para public/maplibre/ (ignorado no git) em dev e build.
- /linha/[id] agora é a tela da rota (mapa + cartões; "O ponto está certo", "Marcar/Mudar o ponto"); edição de paradas foi para /linha/[id]/editar. Editar a lista mantém o ponto das paradas com o mesmo endereço.
- /ajustes: app de navegação (Waze/Google Maps) e base (endereço ou "usar onde estou").
- Verificado: lint, tipos, 73 Vitest (PGlite), build, 64 e2e (chromium+webkit 360/390, Geoapify simulado), screenshot webkit 360; Geoapify real (script): tile 200, rua com número exata, "Avenida Nova York 100, Lins" não achou (OSM fraco em número).
- NÃO verificado: login real na produção, mapa com tiles reais no navegador (e2e usa tile vazio), iPhone/Android reais, GPS.

## F5 Rota do dia — 14/12/2026 (branch feat/f5-rota-horarios)
- lib/rota: `otimizar()` (prioritárias primeiro, vizinho mais próximo + 2-opt, atraso de janela custa 15× o tempo de viagem) e `planejar()` (previsão de horário/km de QUALQUER ordem). Funções puras, 12 testes. A IA não participa.
- Tempo/distância são ESTIMADOS (linha reta × 1,35, 40 km/h, 5 min por parada) e a tela diz "aproximado". Decisão: não gastar crédito do Geoapify para ordenar (reotimizar fica de graça); rota real de estrada com Geoapify Routing fica no Backlog (ADR-007 previa matriz).
- /linha/[id]: "Saio às" (guardado no aparelho), previsão (km, volta às, atrasadas), "Melhor ordem" (grava; feitas ficam na frente, sem ponto vão ao fim, guarda km antes/depois em linha.km_*), Subir/Descer com gravação, "Chega ~HH:MM" por parada e aviso quando passa do limite.
- Verificado: lint, tipos, 87 Vitest, e2e (chromium+webkit 360/390); screenshot conferido.
- NÃO verificado: ordem/horários com a lista real do motorista-piloto (premissas de velocidade e 5 min/parada), iPhone/Android reais.

## F6 Modo Em rota (tela C) — 14/12/2026 (branch feat/f6-em-rota)
- /linha/[id]/rota: progresso "7 de 20 · coletas faltando", mapa com a parada atual destacada e trajeto do que falta, cartão da parada com "Chega ~HH:MM", "Depois" (3 próximas) e barra fixa embaixo: **Abrir no Waze / Google Maps** (conforme /ajustes; usa o ponto, ou o endereço escrito se não houver ponto), **Feito**, **Não deu** (folha com motivo), desfazer por 8 s.
- "Deixar para depois" (manda a parada ao fim) e "Refazer a ordem daqui" (GPS do celular; sem GPS usa a última parada feita) a qualquer momento; feitas ficam na frente.
- Estado salvo a cada toque: marca vai ao banco (parada.status + evento) e fica numa fila no aparelho (localStorage) até o servidor confirmar; sem sinal a tela avança e envia quando voltar. Sempre retoma na 1ª parada pendente; sem pendente = "Linha concluída". Linha vira em_rota ao começar e encerrada ao acabar (desfazer reabre).
- /linha/[id]: "Começar/Continuar a rota" (único botão principal); "Melhor ordem" virou secundário; "Mudar as paradas" só em rascunho. /inicio mostra "Continuar a rota".
- Verificado: lint, tipos, 92 Vitest, e2e chromium+webkit 360/390 (rota inteira: marcar, previsão, ordem, começar, feito, desfazer, sem sinal, recarregar, não deu, concluída); screenshot conferido.
- NÃO verificado: Waze/Maps abrindo de verdade no celular, GPS real, PWA instalado (sem sinal real/Service Worker: a fila só cobre marcas, a página não abre sem rede), mapa com tiles reais, lista real do piloto.

## Endurecimento + rota por estrada — 15/12/2026
- Relatório de testes do app no ar: docs/_projeto/RELATORIO-TESTES-2026-12-15.md. Funções Vercel fixadas em gru1 (antes iad1, longe do banco); cabeçalhos de segurança + CSP enxuta; /design some só em produção; robots.txt.
- "Calcular tempo pela estrada" (/linha/[id]): 1 chamada ao Geoapify Routing por ordem (créditos: 1 a cada 10 pontos, pela trava do dia), coordenadas lidas do banco; planejar() aceita trechos reais e volta ao aproximado se a ordem mudar. Não muda a ordem.
- Verificado: lint, tipos, 96 Vitest. NÃO verificado: resposta real do Geoapify Routing (formato lido da documentação), custo real em créditos, e2e, celular.

## Feedback do motorista (15/12/2026) — PR 1: Calcular rota
- Causa da "ordem errada": a saída usada pelo app era a base de Ajustes (outro endereço, escondido), não a que o motorista pensou; sem base a ordem ficava como falada. Agora "Saio de" aparece na tela da linha (Trocar / Estou saindo daqui) e sem saída pede antes de calcular.
- UM botão "Calcular rota" (ordena + tempo/km por estrada, 1 ação no servidor); "Melhor ordem" e "Calcular tempo pela estrada" saíram. Se a estrada falhar (cota/rede), a ordem vale e a tela usa o aproximado.
- otimizar(): custo sem arredondar + desempate por quem chega antes (volta à base "perto→longe" e "longe→perto" custavam o mesmo e saía ao acaso). Teste com as coordenadas reais do caso.
- NÃO verificado: resposta real do Geoapify Routing na produção; webkit-360 do e2e de rota oscila no trecho sem sinal (já existia).
- **Banco (achado grave):** Vercel mostrou 640× EMAXCONNSESSION (pooler Supabase em modo session, 15 conexões; o mapa pede dezenas de tiles de uma vez). Isso derrubava login/foto/áudio e a tela dizia "não consegui ler". getDb() agora usa a porta 6543 (modo transaction) com `max_pipeline: 1` (sem isso o pooler travou: 5 consultas na mesma conexão = sem resposta) e `idle_timeout`. Medido no Supabase real: 60 consultas paralelas + transação ok. /api/extrair responde 503 "servidor ocupado" quando o banco falha.
- **Fotos:** 1 foto por pedido, até 10 prints, tentam de novo sozinhas (503/rede), falha de uma não perde as outras ("Li 2 de 3"), cartões repetidos entre prints entram 1 vez (lib/ia/juntar.ts), lado até 2400 px (print comprido ficava ilegível a 1600), limite 40 leituras/h.
- **Microfone:** código e cabeçalhos estavam certos (Permissions-Policy microphone=(self)); sem prompt costuma ser microfone bloqueado no site, navegador de dentro de outro app ou permissão do Android. Agora cada erro (bloqueado/sem microfone/em uso/sem getUserMedia) diz o que fazer e há o plano B "Usar o gravador do celular" (input audio capture). NÃO verificado em celular real.
- **PWA:** ícones novos (pino + rota, grafite/âmbar): 192, 512, maskable 512, apple-icon 180, icon.svg; manifest com id/scope/maskable; favicon.ico padrão removido. NÃO verificado: instalação em celular real.
- Próximos PRs, em ordem: fluxo conferência→mapa→arrastar (2) · Feita/Não feita/Depois/Exibir rota (3) · Fechar o dia (4) · entrada mais completa (5).

## Feedback do motorista (15/12/2026) — PR 2: Tela da linha
- Conferência → "Salvar e calcular a rota": a tela da linha abre, acha os endereços e calcula uma vez (só logo ao abrir; depois o motorista decide). Mapa pequeno com "Tela cheia" (Esc/botão fecha), lista embaixo na ordem da rota.
- Reordenar: alça "Mover" em cada parada pendente — arrasta com o dedo (ponteiro + rolagem automática nas bordas) ou usa setas do teclado (leitor de tela anuncia a nova posição). Sai "Subir/Descer". A ordem grava na hora; o tempo real por estrada é rebuscado ~2 s depois de parar de mexer (1 crédito, com a trava de cota; falhou = não repete para a mesma ordem).
- "Editar" em cada parada abre a folha de edição ali mesmo (editarParadaAcao: sessão + zod + dono por join; se o endereço mudou, o ponto antigo é apagado e a tela acha de novo).
- Barra fixa embaixo: "Calcular rota" → depois "Começar a rota" + "Calcular de novo".
- Segurança/LGPD/infra deste bloco: nova action só aceita parada do próprio usuário (join com linha.usuarioId, FOR UPDATE), campos com limite de tamanho (zod), sem SQL por texto; nada novo guardado (nenhum áudio/foto/dado extra); coordenada de endereço editado não sobrevive à mudança; chamadas ao Geoapify seguem na trava diária e com espera de 1,8 s (evita rajada ao arrastar); nenhuma consulta nova pesada.
- e2e: arrastar (mouse + setas), tela cheia e editar parada em chromium/webkit 360 e 390. O trecho "sem sinal" do e2e de rota oscila quando os 4 navegadores rodam juntos (já oscilava antes deste PR; sem CI de e2e). Revisar junto com o PR 3 (mexe em em-rota).

## Feedback do motorista (15/12/2026) — PR 3: Feita / Não feita / Deixar para depois / Exibir rota
- Botões e etiquetas agora dizem "Feita" e "Não feita" (motivos: Cliente ausente, Fechado, Endereço errado, Recusou, Sem tempo, Outro motivo). "Deixar para depois" manda a parada para o fim e avisa. "Exibir rota" (no alto da tela Em rota e na tela de linha concluída) abre a lista editável a qualquer hora; a lista mostra feitas/não feitas (com o motivo) e só as pendentes têm "Mover".
- **Bug real achado pelo e2e:** o Next 16 guarda as telas já visitadas e as mostra de novo com o estado antigo (botão preso em "Abrindo…", paradas sem as marcas novas). `useAoVoltar` busca os dados de novo ao reaparecer e solta os botões.
- **Risco conhecido (backlog):** se o sinal cai no meio de uma atualização da tela, o Next recarrega a página e, sem service worker, o navegador mostra "sem internet". As marcas ficam salvas no celular e o envio espera o "online" (agora nem tenta enviar sem sinal). Corrigir de vez = service worker com a casca do app (PWA offline), a fazer.
- Segurança/infra: nenhuma action nova; só textos, ordem de telas e atualização de dados; sem consulta nova pesada.
- e2e (4 navegadores juntos) passou; as oscilações antigas do "sem sinal" eram duas: clique no mesmo instante do corte de sinal e atualização do Next ainda em curso; o teste agora espera.

## Feedback do motorista (15/12/2026) — PR 4: Fechar o dia + histórico
- Botão fixo "Fechar o dia" (no alto da tela Em rota, na barra da linha e na tela "Linha concluída"): abre o resumo (feitas, não feitas com o motivo, pendentes) e só fecha quando o motorista confirma. O app **não fecha mais sozinho** quando acaba a última parada.
- Dia fechado vira "Finalizado": tela só de consulta (cada parada com o resultado), "Reabrir o dia" volta para a rota. Tela Em rota de um dia fechado redireciona para a consulta. Marca atrasada vinda da fila do celular entra, mas o dia continua fechado.
- Início: aviso "Dia finalizado" e lista "Dias anteriores" (últimos 14 dias fechados, com as contas); cada um abre a consulta.
- Eventos novos no banco: `dia_fechado` (com a contagem) e `dia_reaberto`. Sem tabela nem coluna nova.
- **Bug real corrigido (achado pelo e2e):** a marca saía da fila do celular antes da tela atualizar e, se a atualização demorasse/falhasse, a parada voltava a aparecer pendente. Agora `marcarAcao` revalida a rota na própria resposta (tela nova vem junto).
- Segurança/LGPD/infra: `fecharDia`/`reabrirDia` conferem o dono no UPDATE (where usuario_id) e usam id validado com zod (uuid); sem dado novo de terceiros; histórico limitado a 14 dias por consulta (máx. 60) e só do próprio usuário; o resumo mostra só endereço/cliente já salvos e o motivo (texto curto, zod máx. 60). Custo: 2 consultas pequenas no Início (uma lista + uma contagem agrupada), sem N+1; revalidar a rota a cada marca troca o `router.refresh` separado por 1 render só.
- Não verificado: celular real, produção, dia com muitas paradas (90) fechando no 4G.

## Feedback do motorista (15/12/2026) — PR 5: Adicionar mais paradas
- Na conferência (linha nova e "Mudar as paradas"): botão "Adicionar mais paradas" abre uma folha com **Falar mais**, **Foto ou prints** e **Colar ou digitar**. As lidas entram no fim da lista; o que já estava ali não muda; cartão repetido (mesmo trecho lido de novo, print que se sobrepõe) não entra de novo e o aviso diz quantas ficaram de fora. "Adicionar parada" virou "Digitar uma parada".
- Áudio longo: o gravador continua parando sozinho em 4 min (cabe folgado no limite de envio); lista grande = gravar em partes e usar "Adicionar mais paradas" a cada parte (texto de ajuda na tela de gravar). Fotos: até 10 por vez, quantas rodadas quiser.
- Limite de 90 paradas (`MAX_PARADAS`): o que não cabe não some em silêncio ("não coube"), e os botões de adicionar se desligam com a lista cheia. Se a folha fechar durante a leitura, o resultado atrasado é descartado (não sobrescreve a lista).
- Segurança/LGPD/infra: nenhuma rota nova (usa `/api/extrair`, que já exige sessão, rate limit, tamanho e cota); áudio/foto continuam sem ser salvos; o rascunho local (nomes e endereços de terceiros no celular) é apagado ao salvar. Sem consulta nova no servidor.
- Não verificado: microfone/câmera em celular real, leitura real da IA (e2e simula), prints reais da Rodonaves em sequência.

## PR 6: Service worker (app abre sem sinal)
- `public/sw.js` (sem biblioteca) + `public/offline.html` + `app/registrar-sw.tsx` (só em produção). Guarda no celular **só o que não é de nenhum motorista**: `/_next/static`, ícones, arquivos do mapa e os quadradinhos do mapa (só resposta 200, máx. 300; economiza cota do Geoapify). Páginas, RSC, `/api/*` e gravações **nunca** entram no cache: passam direto pela rede.
- Sem sinal, abrir ou recarregar uma tela mostra "Sem sinal agora" (com a contagem de marcações guardadas, sem ler nome nem endereço) em vez da tela de erro do navegador; volta sozinha quando o sinal volta. As marcações continuam na fila local e saem ao voltar o "online".
- Segurança/LGPD: como nenhuma página nem dado de usuário é guardado, não há o que vazar entre contas no mesmo celular nem o que limpar no "Sair". `sw.js` serve com `no-cache` (atualiza na hora); cache versionado (`ml-v1`) e limpo ao ativar. Não escreve nem lê cookies/sessão.
- e2e: o service worker fica bloqueado nos testes (pegaria os pedidos antes do `page.route`); o `pwa.spec` liga de propósito e confere que só arquivos do app ficam guardados e que offline aparece o aviso.
- **Backlog:** abrir a própria rota (paradas já carregadas) sem sinal exigiria cache de página por usuário + limpeza no "Sair" (dados de terceiros no cache); fica para decidir. Hoje: tela já aberta continua funcionando offline; ao recarregar sem sinal, aparece o aviso até o sinal voltar. Background Sync não existe no iPhone, por isso a fila continua em página.
- Não verificado: iPhone/Android reais (instalado como app), comportamento em sinal intermitente de verdade.

## Correções de uso (pedido do motorista, via Senna)
- Reordenar: o cartão inteiro arrasta (dedo segura ~0,3 s e arrasta; antes disso o dedo rola a página; mouse arrasta direto). Alça (ícone) pega na hora e aceita setas. Solta valendo onde o dedo saiu. Botão "Mover" com texto e "Marcar no mapa" / "Mudar o ponto" saíram: endereço errado se corrige em "Editar" (texto). Dica "segure uma parada e arraste" acima da lista.
- Folha de editar (BottomSheet) não balança mais: sem rolagem lateral, fundo travado enquanto aberta, campo de hora cabe na coluna, fontes ≥ 16 px (iPhone não dá zoom). e2e confere nos 4 tamanhos.
- Segurança/infra: nada novo no servidor (reordenar usa a mesma action com checagem de dono; `/api/ponto` continua autenticada). Só código de cliente e CSS; sem dado novo, sem dependência nova, sem custo.
- e2e: `arrastar.spec` (mouse pelo corpo e pela alça; toque real por CDP no Chromium, WebKit só mouse). `rota.spec` ficava instável por recarregar com `?calcular=1` (refazia a ordem): agora usa endereço limpo.
- Não verificado: dedo de verdade em iPhone/Android (segurar para arrastar, rolagem com a lista longa), VoiceOver/TalkBack no arrastar.

## Rota em Lins (Senna, 15/12): 97 km, parada fora do mapa, linha pulando a base
- Causa (reproduzida no Geoapify real): "Rua Pedro Lemos Garcia, Lins" volta certa em Lins mas com nota 0,36 (o Geoapify baixa a nota quando a cidade vem no texto); o app pegava só o 1º resultado e recusava abaixo de 0,5, e com número aceitava qualquer cidade. A rua ficava sem ponto ou caía em rua parecida de outra cidade (Araxá/MG, Nova Iguaçu/RJ), e o km ia a 97.
- Agora (`lerBusca`): pede 5 resultados e fica com o 1º que vale: rua/casa, **na cidade escrita na parada** (sem cidade = até 20 km da base) e no máximo 150 km da base; nota da rua ≥ 0,3; número que o mapa não conhece vira "aproximada". Nada fora disso entra: a parada fica com "?" e o aviso "não achei no mapa. Toque em Editar e confira a rua e a cidade". Cache de endereços com chave nova (`v2`): o que foi guardado antes não volta.
- Teste real (4 ruas em Lins, base no centro): todas em Lins, base→1→2→3→4→base = 15 km, 24 min pela estrada.
- Linha azul (as duas telas): base → paradas na ordem da lista → base (`trajetoDoDia`).
- Linha antiga do teste do Senna continua com o ponto errado gravado: refazer a linha (ou Editar a parada) busca de novo.

## Pular / mudar a ordem mais simples (Senna, 15/12)
- Pesquisa: Circuit ("Make next stop"), Routific ("Go here first" e re-tentativa mais tarde), Upper ("Go here" + pular e voltar). Padrão: na rota, 2 gestos só: **pular esta** e **ir agora em outra**, sempre com desfazer.
- Em rota: "Deixar para depois" e "Refazer a ordem daqui" (links pequenos) saíram. Agora: botão grande **"Pular, faço depois"** (vai para o fim da lista) e, em cada uma das próximas 3, botão **"Ir agora"** (vira a atual, o resto não muda). Os dois mostram o **Desfazer** na barra de baixo (volta a ordem de antes). "Arrumar o que falta pelo caminho mais curto" ficou como link discreto (só com 3+ faltando).
- Na linha: a alça "Mover" (botão quadrado que não fazia nada ao tocar) virou **pontinhos no canto do cartão** (sinal de arrastar); tocar nela explica "segure e arraste". "Editar" ocupa a largura toda e a folha da parada ganhou **"Fazer primeiro"** e **"Deixar para o fim"** (para quem não quer arrastar).
- Segurança/infra: nenhuma action nova (tudo usa `reordenarAcao`, que confere o dono); só tela.
- Não verificado: dedo real no celular; a linha azul no e2e (o canvas do mapa sai em branco na captura headless; a ordem do traço tem teste unitário).

## Ordem de carregamento (Senna, 24/12) — ADR-008
- O cálculo da "melhor ordem" saiu inteiro: `otimizar()`, "Calcular rota"/"Calcular de novo", "Arrumar o que falta pelo caminho mais curto" e as actions correspondentes. A linha fica na ordem do print, fotos, áudio ou texto; só o motorista muda (arrastar, Fazer primeiro, Deixar para o fim, Pular, Ir agora).
- Tempo e km pela estrada: a tela pede sozinha para a ordem atual (`POST /api/estrada`: sessão, zod, 120/h por usuário, cota do dia; 1 vez por ordem, guardado só na memória). É rota e não action para não segurar os toques.
- Fotos: numeradas, com "← Antes" para acertar a ordem. Prompt da IA reforça: não reordenar nem reagrupar.
- Segurança/LGPD/custo: nada novo guardado; coordenadas vêm do banco; só o dono; sem dependência; mais chamadas ao Routing (antes só no botão), dentro da trava do dia.
- NÃO verificado: celular real, WebKit (só Chromium nesta rodada), leitura real da IA com o prompt novo, ordem devolvida pela galeria em cada aparelho, resposta real do Routing.

## Dia do motorista (24/12): voltar depois, fechar, apagar
- **Número fixo:** nada na tela Em rota muda a ordem. "Não deu" abre **"Volto mais tarde"** ou o motivo. Quem fica para voltar usa o status `pulada` (já existia no banco, sem migração) e aparece em "Para voltar". "Ir agora" só troca a parada atual (`ml:foco:<linha>` no aparelho). Tudo isso funciona sem sinal, na mesma fila das marcas (`usar-marcas.ts`).
- **Fechar o dia:** primeiro "Falta marcar", com Feita / Não deu ali mesmo; só fecha depois de enviar as marcas guardadas no celular (antes elas podiam ficar presas). "Finalizado": o que ficou no alto, feitas recolhidas, e resumo por link do WhatsApp (sem serviço novo; endereço e motivo só do que ficou, número das feitas).
- **Início:** linha dos últimos 3 dias sem fechar aparece com "Fechar agora".
- **Apagar:** apaga de verdade (paradas e eventos em cascata), só o dono, com confirmação.
- **Limpeza de 3 dias:** roda quando o motorista abre o Início, só nas linhas dele. Guarda por 3 dias depois do dia da linha (a de sexta aparece na segunda). `LIMPEZA_DESDE` = 24/12: as linhas de antes só saem se ele apagar.
- Limite conhecido: quem parar de abrir o app fica com as linhas no banco; a limpeza por agendamento entra com a base de empresa e papéis.
- NÃO verificado: celular real, WebKit (só Chromium nesta rodada), WhatsApp abrindo com lista muito longa.

## Conta e segurança, fase 1 (Senna, 24/12) — ADR-009
- Tela `/ajustes/conta` ("Senha e aparelhos"): trocar a senha (derruba os outros aparelhos), ver em quantos aparelhos a conta está aberta e sair de todos.
- Senha nova: 12 a 128 letras, conferida contra vazamentos conhecidos (Have I Been Pwned: só 5 letras do hash saem do servidor; se o serviço cair, segue sem travar e deixa log).
- Sessão: 90 dias no máximo, 30 dias parada. Conta bloqueada não entra e perde as sessões na hora.
- Terminal: `pnpm conta:senha -- --usuario x`, `pnpm conta:bloquear -- --usuario x`, `pnpm conta:desbloquear -- --usuario x`.
- `evento_seguranca` (migração 0004): entrou, errou, trocou a senha, bloqueio. IP só como HMAC, sem nome nem senha; faxina apaga o que passou de 6 meses.
- "Sair" apaga o que ficou guardado no celular; o rascunho da linha nova é separado por usuário.
- Next 16.5.1 → 16.5.3 (correções de segurança).
- Não verificado: iPhone real e WebKit nestas telas; consulta real de vazamento (rede bloqueada no ambiente de teste).

## Trava por usuário no banco (24/12) — ADR-010, entrega A dos papéis
- Todo acesso a dado de motorista passa por `comoUsuario()` (`lib/db/como-usuario.ts`): o banco só mostra o que é daquela conta, mesmo se a consulta esquecer o filtro. Nenhuma tela mudou.
- Migração 0005: papel `app_web`, permissões mínimas, políticas em 7 tabelas, somas de cota em `privado.*`. Aplicar ANTES de publicar o app; para desfazer, voltar o app antes do SQL.
- Tabela nova: classificar em `lib/db/trava.test.ts` (o teste quebra até isso ser feito).
- Verificado: Vitest, build, 58 e2e (Chromium 360/390), Postgres 16 com dono sem superusuário (aplica, desfaz, reaplica). Custo medido com atraso simulado: de 7 a 30 ms por tela.
- NÃO verificado: celular real, WebKit.

## Papéis e convites por tela (24/12) — ADR-011, entrega B
- `/empresas` (administrador), `/pessoas/[empresa]` (convidar, confirmar, mudar papel, desligar), `/convite/[código]` (aceitar com conta nova ou com a que já tem). "Sair da empresa" fica nos Ajustes.
- Migração 0006: `empresa`, `vinculo`, `link_acesso`, regras em `privado.*`. Aplicar ANTES de publicar o app; para desfazer, voltar o app antes do SQL. O código fica em `lib/acesso`.
- Primeiro administrador, uma vez só: `pnpm conta:admin -- --usuario x --nome "X"`.
- Administrador, despachante e responsável entram de novo a cada 12 horas; motorista continua em 90 dias. Despachante e responsável só montam linha própria se também forem motoristas.
- Lição: não trocar um formulário depois de a tela abrir (a tela Entrar perdia o que já tinha sido digitado).
- Verificado: Vitest, build, e2e do convite ao desligamento (Chromium 360/390), Postgres 16 com dono sem superusuário (aplica, desfaz, reaplica, tentativas de furar recusadas).
- NÃO verificado: celular real, WebKit, WhatsApp de verdade.
- Próximo: entrega C (senha esquecida, histórico de acessos, segundo código, acesso parado). O painel do despachante já pode usar empresa e papéis.

## Linha enviada pela empresa (24/12) — ADR-012, fase 3 do painel do despachante
- `/painel/[empresa]` (despachante e responsável): motoristas do dia, colar a lista ou CSV com colunas ajustáveis, inverter, arrastar, passar parada de um motorista para outro, enviar, trazer de volta, acrescentar no fim. Celular, tablet, notebook e PC (container queries em `painel.css`).
- Início do motorista: "Seguir linha do dia" abaixo de "Montar minha linha". Só aparece para quem é de uma empresa. A linha que ele monta continua igual.
- Linha enviada: o motorista marca, mas não muda endereço, ordem nem número; "Tirar do meu celular" e a limpeza de 3 dias só escondem. Parada nova entra no fim e ele é avisado na tela.
- Migração 0007: colunas novas em `linha`, `parada` e `evento`, políticas da empresa e três gatilhos. Aplicar ANTES de publicar o app; para desfazer, voltar o app antes do SQL.
- A lista colada é lida no próprio navegador (sem IA). O painel não recebe a posição de ninguém. Atualiza ao voltar para a tela e a cada 60 s.
- Decisões: sem endereço não envia, sem cidade só avisa; quem foi desligado some da lista, e o rascunho dele só pode ser passado inteiro para outra pessoa.
- Lição (teste): a barra fixa de baixo pode cobrir a alça de arrastar; o teste espera a alça ficar livre.
- Verificado: Vitest, build, e2e (Chromium 360/390), telas em 5 larguras. Leitura do dia com 30 motoristas e 1.500 paradas: 45 ms em Postgres 16 local.
- NÃO verificado: aparelho real, WebKit, tempo de salvar em Postgres, lista de verdade da empresa (o formato é suposto; arquivo do Excel precisa ser copiado e colado ou salvo como CSV).

## Linha sem sinal, volumes e lugar no caminhão (24/12) — ADR-013
- **Sem sinal:** recarregar ou abrir o app sem rede mostra a linha do dia guardada no celular (`/sem-sinal`), com navegação, Feita, Não deu e Volto mais tarde. Quando o sinal volta, a linha de verdade abre sozinha e envia as marcas. Substitui o item de Backlog do PR 6.
- **Volumes e lugar no caminhão:** em destaque no cartão, acima do endereço. A IA lê a quantidade da lista; o lugar (frente, meio, fundo; esquerda, direita) é opcional. Na linha da empresa, volumes vêm do despachante (campo próprio e coluna na importação) e o lugar quem diz é o motorista. Código em `lib/linha/carga.ts`.
- Migração 0008: `parada.volumes`, `parada.lugar` e o gatilho `parada_da_empresa` com volumes. Aplicar ANTES de publicar o app; para desfazer, voltar o app antes do SQL.
- Se o Gemini recusar o esquema novo (400), a leitura tenta de novo sem os dois campos e deixa log.
- Verificado: lint, tipos, Vitest, build, 70 e2e (Chromium 360/390, com a rede cortada de verdade no teste), site mudo simulado (abre a cópia em 10 s).
- NÃO verificado: celular real, WebKit/iPhone, leitura real do Gemini com volumes e lugar, tempo de salvar no banco de produção.

## Fim do dia do despachante (29/12) — ADR-014, fase 4 do painel
- `/painel/[empresa]?v=fim`: por motorista, feitas, não feitas e sem marcar; cada pendência vai para um dia e um motorista, fica na base ou volta ao remetente (na coleta: deixar para depois ou cancelar). "Mudar" desfaz enquanto a outra linha não foi enviada.
- Dar baixa (marca nossa, não mexe no sistema da empresa), planilha CSV do dia, "Na base" e aviso de dias que ficaram para trás. A história das tentativas aparece na parada.
- Hoje só pede destino depois que o motorista fecha o dia (ou com "Resolver mesmo assim"). Dá para abrir até 90 dias atrás.
- Migração 0009: tabela `servico`, `parada.servico_id` e `tentativa`, gatilhos, `privado.pendencias` e `privado.limpar_dados_da_empresa`. Aplicar ANTES de publicar o app; para desfazer, voltar o app antes do SQL.
- `/api/faxina` todo dia às 3h30 (cron da Vercel, precisa do `CRON_SECRET` na Vercel): apaga dados vencidos e mantém o banco em uso.
- Lição: política do banco que chama função por linha não aguenta tabela grande. Medido em Postgres 16 local, 30 motoristas e 135 mil paradas: pendências 11 s → 0,06 s; leitura do dia cheio 0,11 s; realocar e dar baixa abaixo de 0,05 s.
- Verificado: lint, tipos, Vitest, build, 35 e2e (Chromium 390) e o painel também em 360; telas em celular, tablet e PC.
- NÃO verificado: aparelho real, WebKit, planilha aberta no Excel, e se o toque diário basta para o Supabase não pausar.

## Painel do dono (30/12) — ADR-015, fases 1 a 3
- `/gestao/[empresa]`: Hoje (o que precisa dele, linhas do dia, recado pelo WhatsApp), Pendências (3 tentativas ou mais vêm para ele), Resultados (período, tipo, gráfico, motivos, cidades, clientes), página do motorista, Frota (veículos, com quem está, vencimentos) e Relatórios (texto, planilha, papel). Regras em `lib/gestao`.
- Migração 0010: `veiculo`, `uso_veiculo`, `vencimento`, `resumo_dia` e as funções `privado.*` do painel. Próxima livre: 0011.
- `pnpm teste:exemplo` enche a empresa de teste com dados inventados a partir de hoje; rodar de novo no dia de mostrar. `pnpm teste:apagar` tira tudo.
- Verificado: lint, tipos, 309 Vitest, build, e2e no Chromium 360, 390 e 1366 (painel do dono, despachante, convite, início, conta); telas conferidas em 390, 820, 1366 e 1920. Postgres 16 com 98 mil paradas: cada leitura até 21 ms; limpeza e volta da migração testadas.
- NÃO verificado: celular real, iPhone/WebKit, impressão em papel, WhatsApp de verdade, limites com uma empresa de verdade.
- Falta: regras por empresa (limites).

## Acessos e privacidade (02/01/2027) — ADR-016
- Senha esquecida: link de 60 min e uso único, em Pessoas (empresa) ou Empresas (administrador do app), `/senha/[codigo]`.
- Segundo código obrigatório para o administrador do app (`/ajustes/conta/codigo`, `/entrar/codigo`); perdeu tudo: `pnpm conta:tirar-codigo -- --usuario x`.
- Histórico em `/ajustes/conta` e `/pessoas/[empresa]/historico`; aviso de acesso parado há 30 dias.
- `/privacidade` (aviso com versão), `/ajustes/privacidade` (IA, cópia, excluir conta), prazos na limpeza diária. Registro: PRIVACIDADE.md.
- Migração 0011: `link_senha`, `segundo_fator`, colunas em `usuario` e funções `privado.*`. Aplicar ANTES de publicar. Próxima livre: 0012. Variável opcional nova: `CONTATO_PRIVACIDADE`.
- De passagem: `text-corpo-forte` não existia no Tailwind, e os subtítulos do app inteiro saíam sem destaque.
- Verificado: lint, tipos, Vitest, build, e2e no Chromium 360 e 390; telas conferidas em 360, 390 e 1280. Postgres 16 com dono sem superusuário, 3 mil contas e 300 mil eventos: leituras até 72 ms; ida, volta e ida de novo da migração.
- NÃO verificado: celular real, iPhone/WebKit, aplicativo de senhas de verdade, WhatsApp de verdade, produção.

## Cópia de segurança (02/01/2027) — ADR-017
- `pnpm banco:copia` (fazer uma por semana), `pnpm banco:conferir -- --arquivo X`, `pnpm banco:restaurar -- --arquivo X` (banco vazio em `RESTAURAR_URL`). Código em `lib/db/copia.ts`. Sem migração e sem dependência nova.
- Verificado no Postgres 16: 313 mil linhas copiadas em 4 s e restauradas em 9 s num banco vazio, com contagem igual; recusa banco com dados, senha errada e arquivo mexido.
- NÃO verificado: rodar no Windows e contra o Supabase.
## Próximo (1 fase)
- Em paralelo: F2a setup sem chaves (PASSO-A-PASSO.md §3), pode rodar antes da F0 acabar.
- F0: conversa com o motorista-piloto, foto do papel, registro de 1 dia, teste do Spoke, spike (geo ≥ 90%, IA ≥ 95%).
## Decisões e premissas
- 09/12 PWA, otimização atrás de adaptador `otimizar()`, Gemini Flash grátis — ADRS.md.
- 09/12 **REGRA MÁXIMA: sempre gratuito, nenhuma conta com cartão; se algo pedir cartão, parar.** Google Maps DESCARTADO (pedia cartão + pré-pagamento ~R$ 170). Mapas/endereços = Geoapify Free (3.000 créditos/dia, sem cartão); ordem pelo nosso código (vizinho mais próximo + 2-opt) — ADR-007 (substitui 002/003, revê 005).
- 09/12 Entregas em **várias cidades da região**, não só Lins: geocodificação com filtro BR + viés para a base, sem retângulo; quantas cidades = premissa a confirmar.
- 10/12 Cota Geoapify focada em 1 motorista (o motorista-piloto, até ~59 paradas/dia), mas pronta para escalar: provedor trocável, cache de endereços, contador diário com trava.
- 10/12 O motorista monta a própria ordem; coletas podem ter horário; o chefe às vezes pede prioridade; tudo muda no dia. A otimização é sugestão, nunca imposição.
- 09/12 Spike `spike/geoapify/` (fora do git): 10 endereços públicos → 6 com número, 2 rua, 2 centro de cidade; 10 créditos. Falta o teste com 30 endereços reais (o motorista-piloto faz depois).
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
- Decidir a IA para empresas antes do primeiro cliente (ADR-016) · segundo código opcional para responsável e despachante · janelas de horário (Route Planner do Geoapify ou VROOM) · foto do canhoto · comando de voz "próxima" · app nativo/geofence · multi-empresa.
## Consumo
- —

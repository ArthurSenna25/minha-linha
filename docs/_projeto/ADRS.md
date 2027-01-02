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
Data: 09/12/2026 · Status: **substituída pela ADR-007** (Google exige cartão e pré-pagamento)
**Contexto:** o maior risco é achar o endereço certo no interior de SP. Os termos do Google proíbem usar resultado do Geocoding com mapa não-Google.
**Alternativas:** 1) Google (Geocoding + Routes + Maps JS) 2) OpenStreetMap (Nominatim + ORS/VROOM + MapLibre) 3) Mapbox/HERE
**Critérios:** qualidade de endereço BR, custo no volume do MVP, conformidade de termos, simplicidade.
**Decisão:** Google inteiro — melhor cobertura esperada e custo zero dentro das franquias para até 15 motoristas.
**Consequências:** dependência de um fornecedor; atribuição Google obrigatória; cache limitado pelos termos (guardar `place_id`; coordenada confirmada pelo motorista é dado dele).
**Gatilho para revisitar:** spike da F0 com < 90% de acerto, ou custo > US$ 20/mês.

# ADR-003 · Otimização com `computeRoutes` + `optimizeWaypointOrder` (atrás de um adaptador)
Data: 09/12/2026 · Status: **substituída pela ADR-007** (o adaptador `otimizar()` continua; muda o que fica atrás dele)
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
Data: 09/12/2026 · Status: **revista pela ADR-007** (a parte do Google caiu; a regra ficou mais dura: nenhum serviço com cartão)
**Contexto:** regra do dono: nenhuma cobrança até vender ou escalar.
**Alternativas:** 1) Serviços com franquia + travas que bloqueiam acima da franquia 2) Só serviços sem cartão (OpenStreetMap, Cloudflare) 3) Confiar em alerta de orçamento
**Decisão:** 1 — cotas diárias do Google Maps abaixo da franquia mensal; IA em projeto sem faturamento; Vercel Hobby, Supabase Free, Upstash free; sem domínio próprio. Alerta de orçamento só avisa, não bloqueia, então não é trava.
**Consequências:** exige cartão cadastrado no Google Cloud (nada cobrado dentro das cotas); ao bater a cota o recurso para e o app cai no modo manual; precisa de contador de uso.
**Gatilho para revisitar:** venda, mais de 15 motoristas, ou cota batida mais de 2× por mês.
**Revisão (09/12/2026, ADR-007):** vale a alternativa **2 — só serviços sem cartão**. Geoapify Free no lugar do Google Maps; IA em projeto sem faturamento; Vercel Hobby, Supabase Free, Upstash free. A trava passa a ser nossa: contador diário de créditos no banco, parando bem antes do limite e caindo no modo manual.

# ADR-006 · Banco no Supabase (Postgres) em vez do Neon
Data: 09/12/2026 · Status: aceita (decisão do dono)
**Contexto:** precisamos de Postgres grátis para contas, linhas e paradas; o dono prefere o Supabase.
**Alternativas:** 1) Supabase Free (só o Postgres) 2) Neon Free
**Decisão:** 1 — projeto `minha-linha` em São Paulo, acesso pelo pooler (transaction, 6543) com Drizzle (`prepare: false`). Better Auth continua cuidando do login; não usamos Supabase Auth nem a API REST nesta fase.
**Consequências:** região perto do motorista; projeto grátis pausa após ~7 dias sem uso (reativar no painel); teste em projeto ou schema separado. Os nomes do `.env.example` não mudaram com o Supabase (as 2 variáveis do Google viraram Geoapify na ADR-007).
**Gatilho para revisitar:** pausas atrapalhando o piloto, ou limite do plano grátis atingido.

# ADR-007 · Geoapify grátis (sem cartão) para endereço, mapa e distâncias; otimização no nosso código
Data: 09/12/2026 · Status: aceita (decisão do dono) · substitui ADR-002 e ADR-003, revê ADR-005
**Contexto:** **REGRA MÁXIMA do dono: sempre gratuito, sem cartão, nenhuma chance de cobrança. Se algo pedir cartão, parar.** Ao configurar o Google Maps Platform, o Google exigiu conta de faturamento com cartão e pré-pagamento de cerca de R$ 170. Isso viola a regra, então o Google saiu.
**Alternativas:** 1) Geoapify plano Free (dados OpenStreetMap) 2) OpenRouteService (chave grátis) + Nominatim 3) Google Maps Platform (**DESCARTADA**: exige cartão e pré-pagamento) 4) Mapbox/HERE (pedem cartão ou têm termos de uso restritos; não avaliados a fundo)
**Critérios:** zero cartão e zero risco de cobrança, qualidade de endereço em Lins e região, simplicidade, termos.
**Decisão:** 1 — Geoapify Free para geocodificação (Geocoding API, 1 crédito por chamada), mapa (tiles; MapLibre) e distâncias/tempos (Route Matrix ou Routing). A **ordem das paradas é calculada pelo nosso código** (vizinho mais próximo + 2-opt sobre a matriz de distâncias/tempos), atrás da mesma interface `otimizar(paradas, origem, destino) → ordem + km + min` em `lib/rota/`. Route Planner do Geoapify e OpenRouteService/VROOM ficam como segunda implementação do adaptador. **[hipótese]** qual fonte de matriz usar (Geoapify Matrix ou ORS): decidir na F5 pelo custo em créditos.
**Fatos conferidos em 09/12/2026 (geoapify.com/pricing e /pricing-details):** Free = 3.000 créditos/dia, até 5 requisições/s, **sem cartão**; limites "soft" (acima da cota eles avisam e pedem upgrade; podem bloquear a conta se o aviso for ignorado; não cobram sozinhos). Atribuição "Powered by Geoapify" + OpenStreetMap obrigatória. Custos: Geocoding/Autocomplete 1 crédito; Routing 1 crédito por par de pontos; Route Matrix máx(origens, destinos) × mín(origens, destinos, 10) créditos (matriz 26×26 ≈ 260); Route Planner locais² se < 10 locais, senão locais × 10 (27 locais ≈ 270); tile de mapa 0,25 crédito.
**Spike 09/12 (10 endereços públicos de Lins/região):** 6 com número, 2 só rua (enviados sem número), 2 caíram no centro da cidade; 10 créditos. Falta o spike com 30 endereços reais (critério da F0: ≥ 90% certos sem correção).
**Consequências:** nenhum cartão em lugar nenhum; nossa trava de uso passa a ser o **contador diário no banco** (parar bem abaixo de 3.000 créditos e cair no modo manual), porque a trava do fornecedor é só um aviso; atribuição visível no mapa e na tela de endereço; cobertura de número de casa depende do OpenStreetMap (mais fraca que a do Google no interior) → pin arrastável e agenda de endereços confirmados ganham importância. A regra antiga "resultado Google só com mapa Google" deixa de existir. Os links "Abrir no Waze / Google Maps" por coordenada continuam (são links públicos, sem chave e sem custo).
**[hipótese]** a confirmar nos termos do Geoapify antes do piloto com colegas: se é permitido guardar coordenadas no nosso banco (agenda de endereços) e se o plano Free aceita uso comercial.
**Gatilho para revisitar:** spike com < 90% de acerto nos 30 endereços reais; uso passar de ~2.000 créditos/dia; Geoapify mudar o plano Free ou pedir cartão.

# ADR-008 · A ordem é a da lista (ordem de carregamento); sem otimização de rota
Data: 24/12/2026 · Status: aceita (decisão do dono) · substitui a parte de ordenação das ADR-003 e ADR-007
**Contexto:** o motorista-piloto e os colegas recebem a lista (papel ou app da transportadora) já na ordem das entregas, que é a ordem em que o caminhão foi carregado. Seguindo a "melhor ordem" calculada pelo app, ele perdia muito tempo procurando o volume no caminhão.
**Alternativas:** 1) Seguir sempre a ordem informada 2) Manter a otimização como botão opcional 3) Otimizar respeitando blocos de carregamento
**Critérios:** tempo real de trabalho (não só km), simplicidade, não induzir erro.
**Decisão:** 1. A linha fica na ordem do print, das fotos, do áudio ou do texto. O app só acha os endereços, desenha o caminho, estima horários e conduz parada a parada nessa ordem. O `otimizar()` (vizinho mais próximo + 2-opt) e os botões que o chamavam foram removidos. O motorista continua podendo arrastar, pular, "Ir agora" e "Deixar para o fim".
**Consequências:** horário combinado e prioridade não mudam a ordem, só aparecem como etiqueta e aviso de atraso; a ordem das fotos passa a importar (a tela numera e deixa trocar); o tempo pela estrada é pedido sozinho ao abrir a linha (1 crédito a cada 10 pontos, na trava do dia); as colunas `linha.km_*` e `linha.min_*` ficam sem uso (sem migração).
**Gatilho para revisitar:** o motorista pedir sugestão de ordem para uma parte da linha que não depende do carregamento (ex.: só coletas).

# ADR-009 · Sessão no banco com prazo fixo, senha longa e registro de segurança mínimo
Data: 24/12/2026 · Status: aceita (autorizada pelo dono)
**Contexto:** o app já tem conta real; faltava o próprio motorista trocar a senha, derrubar aparelhos e o dono bloquear uma conta.
**Alternativas:** 1) Manter Better Auth com sessão no banco e completar o que falta 2) Token sem banco (JWT) 3) Trocar para outro serviço de login
**Critérios:** poder derrubar na hora, custo zero, pouca mudança, uso fácil no caminhão.
**Decisão:** 1. Sessão conferida no banco a cada página: no máximo 90 dias, ou 30 sem uso. Senha de 12 letras ou mais, sem exigir símbolo, recusada se já vazou. Registro de segurança com tipo, conta, IP em HMAC e data, guardado por 6 meses.
**Consequências:** o motorista digita a senha de novo pelo menos a cada 90 dias; a checagem de vazamento depende de serviço externo gratuito e, se ele cair, a troca segue com aviso no log; senhas antigas continuam valendo até serem trocadas.
**Gatilho para revisitar:** mais de uma empresa ou papel no app, pedido de login por SMS/passkey, ou motorista perdendo o acesso com frequência.

# ADR-010 · Trava por usuário no próprio banco
Data: 24/12/2026 · Status: aceita (autorizada pelo dono)
**Contexto:** o app conecta como `postgres`, que ignora o RLS; a separação entre contas dependia de cada consulta lembrar o filtro de dono. Com empresas e papéis chegando, um esquecimento mostraria dado de outra pessoa.
**Alternativas:** 1) Só filtro no código 2) Papel sem login (`app_web`) assumido em cada transação, com políticas de RLS 3) Usuário de banco separado, com senha própria, para o app
**Critérios:** proteger mesmo com erro de código, custo zero, nenhum segredo novo, funcionar no pooler em modo transação.
**Decisão:** 2. `comoUsuario(id, fn)` abre uma transação, informa o usuário e vira `app_web`, que tem só as permissões necessárias e não lê as tabelas do login. O filtro de dono no código continua: são duas camadas. Um teste impede `getDb()` fora do login e da trava.
**Consequências:** três idas a mais ao banco por acesso; tabela nova nasce fechada e exige GRANT e política na migração; chamada a mapa ou IA nunca fica dentro da transação. Não protege contra quem consiga rodar SQL livre no servidor (a conexão ainda é `postgres`): isso continua coberto por Zod e consultas parametrizadas.
**Gatilho para revisitar:** segunda empresa usando de verdade (avaliar a alternativa 3) ou lentidão medida.

# ADR-011 · Empresas, papéis e convite por link
Data: 24/12/2026 · Status: aceita (aprovada pelo dono) · sobe o nível do projeto de N2 para N4 (mais de uma empresa)
**Contexto:** as contas só nasciam por comando do dono. Com despachante e motoristas, alguém da empresa precisa dar e tirar acesso sozinho, sem ninguém mexer no banco.
**Alternativas:** 1) Papéis e convites próprios, com a regra no banco 2) Plugin de organizações do Better Auth 3) Continuar por comando
**Critérios:** a empresa se cuida sozinha, ninguém dá mais poder do que tem, custo zero, funcionar pelo WhatsApp.
**Decisão:** 1. Administrador do app cria a empresa e convida o responsável; responsável convida qualquer papel; despachante convida só motorista. O convite é um link de uso único, vale 48 horas, e quem convidou ainda confirma "é essa pessoa" antes de liberar. Quem decide é o banco (`privado.pode_dar`, políticas e gatilho); a tela só repete a regra. O plugin foi descartado porque convida por e-mail, e nossas contas não têm e-mail real.
**Ameaças pensadas:** link repassado (uso único + confirmação); link lido no banco (só o hash fica guardado); subir o próprio papel (o banco recusa); empresa ver a outra (política por empresa); ficar sem responsável (gatilho com trava); conta sem convite (conta e aceite entram juntos ou nenhum entra); computador esquecido aberto (12 horas para quem cuida da empresa).
**Consequências:** o administrador do app não vê motoristas nem linhas das empresas; o vínculo nunca é apagado, só ganha data de fim; a empresa ainda não vê linha nenhuma, isso entra com o painel do despachante, que também decide o que acontece com as linhas abertas de quem foi desligado; o primeiro administrador nasce uma vez, por comando.
**Gatilho para revisitar:** segunda empresa usando de verdade, ou pedido de papel fora destes três.

# ADR-012 · Linha montada pela empresa e seguida pelo motorista
Data: 24/12/2026 · Status: aceita (pedida pelo dono)
**Contexto:** na transportadora, o despachante já sabe a ordem de carregamento e quem leva o quê. Hoje cada motorista digita de novo a lista que recebeu.
**Alternativas:** 1) Usar a mesma tabela `linha`, com a empresa e a data de envio 2) Tabelas separadas para a linha da empresa 3) O despachante entrar na conta do motorista
**Critérios:** não mudar nada para quem monta a própria linha, um só modo Em rota, a empresa nunca ver linha pessoal, custo zero.
**Decisão:** 1. `linha.empresa_id` separa as duas: vazio = pessoal, como sempre foi; preenchido = da empresa. Há uma linha por empresa, dia e motorista. Rascunho só a empresa vê; depois de enviada, o motorista só marca. O banco garante isso com políticas e gatilhos. Trazer de volta só vale antes de ele começar, e parada nova entra sempre no fim, porque o número é a posição no caminhão.
**Ameaças pensadas:** empresa ver linha pessoal ou de outra empresa (política); despachante marcar entrega no lugar do motorista (gatilho); motorista mudar endereço ou apagar o que a empresa mandou (gatilho; apagar só esconde); duas pessoas salvando por cima uma da outra (versão conferida); toque repetido com sinal ruim (mesmos ids, não duplica); motorista desligado continuar vendo clientes (o acesso cai com o vínculo).
**Privacidade:** o painel mostra só linhas da empresa, sem posição no mapa. A lista colada não vai para IA. Endereço vai para o serviço de mapas quando o motorista abre a linha, como já acontecia.
**Consequências:** a linha da empresa fica no banco depois de sair do celular, e falta o prazo de 90 dias; o endereço errado precisa ser corrigido pelo despachante; sem aviso no celular fechado (notificação), o motorista vê a parada nova ao olhar o app.
**Gatilho para revisitar:** a empresa usar de verdade (formato da lista, aviso por notificação) ou precisar de mais de uma linha por motorista no mesmo dia.

# ADR-013 · Linha do dia guardada no celular para abrir sem sinal
Data: 24/12/2026 · Status: aceita
**Contexto:** com a tela aberta, o motorista já marcava sem sinal. Mas se o celular recarregasse o app sem rede (memória cheia, volta do Waze), só aparecia "Sem sinal agora", sem endereço nenhum.
**Alternativas:** 1) O service worker guardar as páginas do motorista 2) Uma tela igual para todo mundo, guardada pelo service worker, que lê uma cópia dos dados deixada pela página 3) Aplicativo nativo
**Critérios:** nada de um motorista aparecer para outro no mesmo celular, saber exatamente o que fica guardado e quando sai, sem biblioteca nem custo.
**Decisão:** 2. `/sem-sinal` é estática e não tem dado de ninguém. A linha fica em `ml:copia:<linha>` (`lib/rota/copia.ts`), só a do dia, sem a base do motorista. As marcas usam a mesma fila de sempre e só saem do celular pela linha de verdade, quando ela abre. Site que não responde em 10 segundos conta como sem sinal.
**Quando a cópia sai:** ao fechar o dia, apagar a linha, sair da conta ou abrir a tela Entrar; no Início, se a linha não está mais aberta para aquela conta (fechada em outro aparelho, trazida de volta pela empresa, pessoa desligada); ao abrir uma linha que não existe mais; e quando o dia passa (às 4 h).
**Privacidade:** a cópia tem nome e endereço de cliente, como o rascunho que já existia. Ela sai na próxima vez que o app abre: um celular sem rede, ou em que ninguém abre mais o app, continua com ela até lá.
**Consequências:** sem sinal dá para ver, navegar e marcar, mas não fechar o dia nem mudar a lista. O mapa não aparece nessa tela.
**Gatilho para revisitar:** celular compartilhado entre motoristas no mesmo turno, ou pedido para montar linha sem sinal.

# ADR-014 · Serviço da empresa separado da tentativa do motorista
Data: 29/12/2026 · Status: aceita (pedida pelo dono)
**Contexto:** no fim do dia sobra parada sem fazer. Ela precisa ir para outro dia ou outro motorista, ficar na base ou voltar para o remetente, e quem olha precisa ver tudo o que já aconteceu com ela.
**Alternativas:** 1) Uma tabela `servico`, da empresa, e cada `parada` virar uma tentativa dela 2) Mudar a parada de linha 3) Copiar a parada e anotar de onde veio
**Critérios:** o dia do motorista que já passou não muda, a mesma pendência nunca vai para duas linhas, menos dado de cliente repetido, custo zero.
**Decisão:** 1. `servico` é fino: empresa, destino (base ou remetente) e baixa. Endereço e cliente continuam só na parada. Ele nasce sozinho quando a linha é enviada, com o mesmo id da primeira parada, e as linhas próprias do motorista não têm serviço. Realocar cria a próxima tentativa no fim da linha escolhida; a situação sai sempre da última tentativa.
**Baixa:** é uma marca de "já lancei no sistema da empresa". O app não escreve em sistema nenhum.
**Ameaças pensadas:** duas pessoas resolvendo a mesma parada (trava no serviço, a segunda recebe "mudou"); motorista marcar como feita depois de realocada (vale a marca, e o painel avisa que ela também está em outra linha); número de tentativa, autor ou data inventados pelo app (quem escreve é o banco); serviço de uma empresa na linha de outra (gatilho); planilha com texto que vira fórmula (apóstrofo na frente).
**Privacidade:** a linha da empresa, com paradas e eventos, é apagada de vez depois de 90 dias. Linha própria do motorista não entra nessa limpeza. Resultados de meses anteriores, se o painel do dono precisar, têm que ser guardados em número, sem cliente.
**Limpeza e banco ativo:** `/api/faxina` roda uma vez por dia (cron da Vercel, grátis), só com o `CRON_SECRET` (até o ADR-016 rodava também a cada login). Usar o banco todo dia ajuda o Supabase grátis a não pausar; o Supabase não garante isso.
**Consequências:** as consultas do serviço perguntam o papel uma vez, não por linha; sem isso, 90 dias de dados levavam mais de 10 segundos.
**Gatilho para revisitar:** a empresa pedir integração com o sistema dela, comprovante de entrega ou prazo de guarda diferente.

# ADR-015 · Painel do dono: resultado em número, frota e o que sobe para ele
Data: 30/12/2026 · Status: aceita (pedida pelo dono)
**Contexto:** quem responde pela empresa precisa ver o dia em poucos segundos, saber o que depende dele, acompanhar meses e não perder data de documento. As linhas somem depois de 90 dias (ADR-014).
**Alternativas:** 1) Guardar só as contas de cada dia antes de apagar 2) Guardar as linhas por mais tempo 3) Ferramenta de relatório de fora
**Critérios:** menos dado pessoal possível, a mesma conta em toda tela, rápido com um ano de dados, custo zero.
**Decisão:** 1. Até 90 dias, os números saem das próprias linhas; a limpeza guarda antes em `resumo_dia` só quantidades por dia, cidade, tipo e motivo, sem cliente, endereço nem motorista. As duas partes usam a mesma função (`privado.conta_paradas`), então o passado não muda de valor quando vira resumo. O despachante resolve o dia a dia; só sobe ao dono o que passa de um limite (60 min sem marcar, 3 tentativas, 2 dias sem baixa, 30 dias para vencer). Os limites são escolha nossa e ainda não foram validados.
**Frota:** veículo não é apagado, sai da frota. Um motorista por veículo e um veículo por motorista, garantido pelo banco.
**Quem vê:** dono, tudo desta parte. Despachante, resultados, relatórios e frota, sem mudar nada e sem os documentos dos motoristas. Motorista, só as datas dele.
**Privacidade:** do exame toxicológico só a data de vencimento, nunca o resultado. Sem ranking de motoristas: a página de cada um compara com a equipe nas mesmas cidades. Sem posição no mapa: "há 1h14 sem marcar" é a última marca. Quem sai da empresa devolve o veículo e as datas dos documentos somem; quem dirigia qual veículo fica 1 ano. O recado sai pelo WhatsApp de quem usa, e o app não guarda telefone.
**Ameaças pensadas:** uma empresa ver a outra (políticas e conferência do papel dentro de cada função); despachante mudar frota ou ler documento (o banco recusa); veículo ou motorista de outra empresa no mesmo registro (chave composta e política); limpeza rodar duas vezes e contar em dobro (trava); motivo escrito à mão ficar para sempre no resumo (vira "Outro motivo"); planilha com texto que vira fórmula (apóstrofo na frente).
**Consequências:** nomes de clientes com mais viagem perdida só existem para os últimos 90 dias. O app não serve como controle de jornada nem como comprovante fiscal.
**Gatilho para revisitar:** o dono pedir limite próprio por empresa, faturamento ou combustível, ou a empresa passar de 30 motoristas.

# ADR-016 · Senha por link, segundo código do administrador e privacidade dentro do app
Data: 02/01/2027 · Status: aceita (pedida pelo dono)
**Contexto:** quem esquecia a senha dependia do terminal; a conta que cria empresas abria só com senha; não havia histórico de quem deu acesso a quem; e a LGPD pede aviso claro, cópia, exclusão e prazo de guarda.
**Alternativas (senha esquecida):** 1) Link de uso único que alguém acima manda pelo WhatsApp 2) E-mail ou SMS 3) Senha provisória criada por quem manda
**Alternativas (administrador):** 1) Número do aplicativo de senhas (TOTP) 2) Chave de acesso (passkey) 3) SMS
**Critérios:** custo zero, funcionar sem e-mail nem telefone cadastrado, quem ajuda nunca ver a senha, pouca coisa nova para manter.
**Decisão:** 1 nos dois. O link vale 60 minutos e uma vez; no banco fica só o hash. A empresa só gera para conta que nasceu de um convite dela, de papel abaixo do de quem gera, e que não esteja em outra empresa; nos outros casos, só o administrador do app. O segundo código é obrigatório para o administrador do app: sem ele, o próprio banco nega (`privado.sou_admin`). São 10 códigos de reserva; perdeu tudo, `pnpm conta:tirar-codigo` no terminal. Dependência nova: `uqr`, que desenha o QR no servidor, para a chave não passar por site de fora.
**Histórico:** cada pessoa vê o que aconteceu na própria conta. O responsável vê convites, papéis e links de senha da empresa, nunca a hora em que cada um entra. Da presença só se guarda o dia do último uso, para avisar de acesso parado há 30 dias.
**Privacidade:** `/privacidade` é pública e tem versão; o registro completo está em PRIVACIDADE.md. A leitura da lista pela IA vem desligada e depende de autorização, conferida no servidor. A pessoa baixa a cópia e exclui a conta sozinha; se passou por empresa, fica um registro sem nome, porque a linha e a prova de acesso são da empresa. Sessão deixou de guardar IP e aparelho.
**Ameaças pensadas:** responsável tomar conta pessoal de quem já usava o app (só conta nascida de convite dele); link aberto pela prévia do WhatsApp (ver não gasta); dois toques ao mesmo tempo (só um vale); link pendente depois de trocar a senha, desligar alguém ou suspender a empresa (morre); senha do administrador descoberta (não abre nada); adivinhar o número (5 erros derrubam a tentativa, 10 travam por 15 minutos).
**Consequências:** quem manda o link pelo WhatsApp precisa ter certeza de com quem fala. Linha própria esquecida some depois de 90 dias. A limpeza roda só uma vez por dia. Os valores novos do tipo de evento ficam no banco mesmo se a migração for desfeita.
**Em aberto:** os termos do Gemini grátis pedem para não enviar dado pessoal, e a lista tem nome e endereço de cliente. A autorização do motorista não fala pelo cliente. Antes de uma empresa usar de verdade: IA paga, outro serviço ou leitura desligada para contas de empresa.
**Gatilho para revisitar:** gestor pedir segundo código, e-mail ou telefone passar a ser cadastrado, ou a primeira empresa de verdade.

# ADR-017 · Cópia de segurança cifrada no computador do dono
Data: 02/01/2027 · Status: aceita (pedida pelo dono)
**Contexto:** o Supabase grátis não dá cópia para baixar. Um erro nosso ou a perda do projeto levaria tudo.
**Alternativas:** 1) Script do projeto que lê o banco e grava um arquivo cifrado no computador do dono 2) `pg_dump` com uma ferramenta de cifra 3) Guardar no GitHub Actions ou num serviço de arquivos
**Critérios:** custo zero, nada instalado além do projeto, dado de cliente nunca fora do computador do dono sem cifra, restauração testada de verdade.
**Decisão:** 1. `pnpm banco:copia` lê tudo num instante só, cifra com AES-256-GCM (chave tirada da senha por scrypt), lê de volta para conferir e guarda em `dados-reais/copias`, fora do git. `pnpm banco:restaurar` só aceita banco vazio, com as mesmas migrações, e usa `RESTAURAR_URL`, nunca a URL do app. O 2 exige instalar o cliente do Postgres na versão certa no Windows; o 3 deixaria dado pessoal num repositório público ou em mais um serviço.
**Fica de fora:** sessões, links de senha, tentativas de login e o cache do mapa.
**Ameaças pensadas:** notebook roubado (sem a senha o arquivo não abre); arquivo trocado ou estragado (o selo não confere); restaurar por cima do banco de verdade (recusa se houver qualquer linha); conta excluída voltar pela cópia (cópia some em 30 dias, e quem restaura exclui de novo quem pediu depois dela).
**Consequências:** a cópia só existe se alguém rodar o comando, e as antigas são apagadas quando uma nova é feita. Senha perdida, cópia perdida. O `BETTER_AUTH_SECRET` não vai junto: sem ele, só o segundo código precisa ser ligado de novo.
**Gatilho para revisitar:** primeira empresa de verdade (cópia automática e guardada em outro lugar) ou banco acima de 200 MB.

# Setup de contas e chaves — CUSTO ZERO (você faz, antes do spike da F0)

> **REGRA MÁXIMA: SEMPRE GRATUITO.** Nenhuma conta com cartão, plano pago ou pré-pagamento. Se qualquer tela pedir cartão, upgrade ou pagamento: **pare e pergunte**. (O Google Maps saiu por isso em 09/12/2026: ADR-007.)

Regras: nenhuma chave no chat, em print ou em arquivo versionado (só `.env.local` e envs da Vercel; se vazar, rotacione). **Nenhum serviço pode conseguir cobrar:** toda conta fica no plano grátis e **sem cartão cadastrado** (ADR-005 revista pela ADR-007).

## 1. Geoapify (mapas, endereços e distâncias) — FEITO em 09/12/2026
1. Conta em https://myprojects.geoapify.com (plano **Free**, **sem cartão**) e projeto `minha-linha`. A chave aparece no projeto.
2. Plano Free conferido em 09/12/2026: 3.000 créditos/dia, até 5 requisições/s. O limite é "soft": se passar sempre, eles mandam e-mail pedindo upgrade (não cobram sozinhos; podem bloquear se ignorarmos). **Nunca aceite upgrade.** Nossa trava é o contador diário no app.
3. Duas chaves (pode ser a mesma no começo; separe quando for para a Vercel):
   - `GEOAPIFY_API_KEY` → usada **só no servidor** (geocodificação e matriz de distâncias).
   - `NEXT_PUBLIC_GEOAPIFY_BROWSER_KEY` → usada no navegador só para os tiles do mapa; **restrinja por domínio** (`*.vercel.app` do projeto + `localhost`) se o painel oferecer **[hipótese: conferir no painel do projeto]**.
4. Atribuição obrigatória no app: "Powered by Geoapify" + "© OpenStreetMap".
5. Spike de endereços: `spike/geoapify/` (fora do git). Rodar com `node --env-file=.env.local spike/geoapify/geocodificar.mts dados-reais/enderecos.txt dados-reais/resultado.csv`.
6. Google Maps Platform: **descartado** (pedia cartão e pré-pagamento de ~R$ 170). O projeto vazio `minha-linha-mapas` no Google Cloud não tem faturamento e pode ser excluído.

## 2. IA — Gemini na camada gratuita (projeto SEPARADO "minha-linha-ia")
1. No Google AI Studio, criar a chave num projeto **sem conta de faturamento vinculada**. Sem faturamento, não há como cobrar: acima do limite, a API só recusa.
2. Escolher o modelo Flash que tenha camada grátis no dia (a página de preços diz "Free of charge" na coluna Free Tier).
3. `GOOGLE_GENERATIVE_AI_API_KEY`.
4. Lembrete: na camada grátis, o que é enviado pode ser usado pelo Google. Só o motorista-piloto usa nesta fase, com o consentimento dele.
Plano B grátis sem cartão: Cloudflare Workers AI (10.000 "neurons"/dia; Whisper para áudio).

## 3. Supabase (grátis)
Projeto "minha-linha" no plano grátis (Free), região **South America (São Paulo)**. Guarde a senha do banco num gerenciador de senhas. Em **Connect**, copie a connection string do **pooler** (Transaction, porta 6543) e salve como `DATABASE_URL` só no `.env.local` e na Vercel. Com Drizzle + postgres.js no pooler, usar `prepare: false`.
Atenção: o plano grátis **pausa o projeto depois de cerca de 7 dias sem uso** (reativa pelo painel). Para teste, use um **segundo projeto grátis** (`minha-linha-teste`) ou um schema `teste` no mesmo banco; nunca rode teste contra os dados do piloto.

## 4. Upstash Redis (grátis)
`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.

## 5. Better Auth
`BETTER_AUTH_SECRET` (gerado localmente), `BETTER_AUTH_URL` = URL `https://<projeto>.vercel.app`.

## 6. GitHub + Vercel (grátis)
`CRON_SECRET` (texto aleatório, só na Vercel): a Vercel manda esse segredo na limpeza diária (`/api/faxina`). Sem ele a rota fica fechada e a limpeza só roda quando alguém entra no app.
Repo **público** (decisão de 09/12/2026): só docs genéricos, nunca dados reais; Secret scanning e Push protection ligados. `.gitignore` com `.env*` e `.claude/settings.local.json` antes do 1º commit. Vercel Hobby (uso pessoal, sem receita), **sem domínio próprio** nesta fase. 2FA em GitHub, Vercel, Supabase, Geoapify (se oferecer) e Google.

## 7. No celular do motorista-piloto
Waze e/ou Google Maps atualizados · permitir localização, microfone e câmera quando o app pedir · instalar pela tela inicial.

## Checklist "continua R$ 0?" (todo mês)
- [ ] Nenhuma conta ganhou cartão cadastrado (Geoapify, Google AI Studio, Vercel, Supabase, Upstash)
- [ ] Geoapify no plano Free; uso diário bem abaixo de 3.000 créditos (painel do projeto) e nenhum e-mail pedindo upgrade
- [ ] Projeto da IA continua sem faturamento
- [ ] Vercel, Supabase, Upstash no plano grátis (e projeto Supabase não pausado)

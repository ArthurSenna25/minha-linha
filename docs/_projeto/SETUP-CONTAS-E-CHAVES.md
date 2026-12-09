# Setup de contas e chaves — CUSTO ZERO (você faz, antes do spike da F0)

Regras: nenhuma chave no chat, em print ou em arquivo versionado (só `.env.local` e envs da Vercel; se vazar, rotacione). **Nenhum serviço pode conseguir cobrar:** toda conta fica no plano grátis e com trava que bloqueia em vez de cobrar (ADR-005).

## 1. Google Maps Platform (projeto "minha-linha-mapas")
1. Criar o projeto e uma conta de faturamento. O Google exige cartão para liberar as APIs, mas não cobra dentro da franquia mensal. Se for sua primeira conta de faturamento do Google Cloud, vem também o crédito de teste de US$ 300.
2. Ativar **só**: Geocoding API, Routes API, Maps JavaScript API.
3. **TRAVA (o passo mais importante):** em APIs e serviços → Cotas, reduzir as cotas por dia para ficar abaixo da franquia mensal:
   | API | Cota/dia | ≈ mês | Franquia grátis/mês |
   |---|---|---|---|
   | Geocoding | 300 | 9.000 | 10.000 |
   | Routes: Compute Routes (otimização, Pro) | 150 | 4.500 | 5.000 |
   | Routes: Compute Routes (comparação, Essentials) | 100 | 3.000 | 10.000 |
   | Maps JavaScript (carregamentos) | 300 | 9.000 | 10.000 |
   Obs.: se o Console mostrar uma cota só para a Routes API (sem separar otimização e comparação), use **150/dia no total**: a franquia mais apertada (5.000/mês) é a que manda.
4. Alerta de orçamento em US$ 1 (só avisa; a trava é a cota).
5. Duas chaves:
   - `GOOGLE_MAPS_SERVER_KEY` → restrita às APIs Geocoding + Routes. Só no servidor.
   - `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` → restrita por referrer (`*.vercel.app` do projeto + `localhost`) e só Maps JavaScript.
6. Confira as franquias e cotas atuais no dia: preços mudam.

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
Repo **público** (decisão de 09/12/2026): só docs genéricos, nunca dados reais; Secret scanning e Push protection ligados. `.gitignore` com `.env*` e `.claude/settings.local.json` antes do 1º commit. Vercel Hobby (uso pessoal, sem receita), **sem domínio próprio** nesta fase. 2FA em GitHub, Vercel, Supabase e Google.

## 7. No celular do motorista-piloto
Waze e/ou Google Maps atualizados · permitir localização, microfone e câmera quando o app pedir · instalar pela tela inicial.

## Checklist "continua R$ 0?" (todo mês)
- [ ] Google Cloud → Faturamento: R$ 0,00 no mês
- [ ] Cotas diárias continuam abaixo da franquia
- [ ] Projeto da IA continua sem faturamento
- [ ] Vercel, Supabase, Upstash no plano grátis (e projeto Supabase não pausado)

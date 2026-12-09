# 05 · Arquitetura e Stack

**Quando ler:** ao escolher ou mudar stack, estrutura de pastas ou tomar decisão técnica.
Em N0/N1 basta §1 e §3 (linhas N0/N1).

## 1. Princípios

- **Arquitetura = decisões caras de reverter.** Invista pensamento nelas (banco, auth, hospedagem, billing, fronteiras de módulo); o resto se muda barato.
- **Atributos de qualidade guiam a arquitetura** (ISO/IEC 25010): adequação funcional, desempenho, compatibilidade, usabilidade, confiabilidade, segurança, manutenibilidade, portabilidade. Escolha os 2–3 que importam neste projeto e declare-os.
- **Simplicidade primeiro (KISS/YAGNI).** Monólito modular antes de microsserviços. Padrão de projeto só se resolver problema concreto.
- **Evolutiva** (Ford/Parsons/Kua): comece simples, proteja com testes e fitness checks, evolua quando a dor aparecer.
- **Separação por responsabilidade** (Martin, Fowler): domínio/regra de negócio não depende de framework/UI; dependências apontam para dentro.
- **DDD** (Evans) só em N3/N4: linguagem ubíqua, contextos delimitados, agregados; em N0–N2 é exagero.
- **Documente o necessário:** C4 (Brown) — diagramas de contexto e containers apenas em N2+; ADR para decisões irreversíveis.

## 2. Estrutura de pastas

- **N0/N1 (plana):** `app/`, `components/`, `lib/` (utilitários), `public/`. Sem `actions/`/`db`.
- **N2+ (camadas):** `app/` (rota/UI) → `actions/` (caso de uso, valida com Zod, checa permissão) → `lib/db` (dados). Server Components por padrão; `"use client"` só com interatividade real. Regra de negócio em funções puras testáveis.

## 3. Stack padrão por nível (verifique versões atuais no setup)

| Camada | N0 | N1 | N2 | N3/N4 |
|---|---|---|---|---|
| Framework | Next.js (App Router) SSG, TypeScript strict | idem | idem | idem |
| Estilo/UI | Tailwind v4 + shadcn/ui só do usado | idem | idem | idem + doc de componentes |
| Conteúdo | arquivos/props | MDX ou headless CMS se o cliente edita | CMS ou painel próprio | idem |
| Dados | — | — | Supabase (Postgres) + Drizzle | + filas/jobs, DR |
| Auth | — | — | Better Auth + RBAC (admin) | + MFA, papéis múltiplos |
| Validação | Zod (servidor) | idem | Zod client+server + React Hook Form | idem |
| E-mail | Resend (ou WhatsApp link) | idem | Resend + React Email | idem |
| Anti-abuso | honeypot/Turnstile | idem | Upstash Ratelimit | + limites por usuário |
| Mídia | `next/image` | idem | Cloudinary (se upload) | idem |
| Pagamento | — | — | — | gateway (ex.: Stripe, Mercado Pago, Pagar.me, Asaas) |
| Observabilidade | Vercel Analytics | + Speed Insights | + Sentry | + logs estruturados, alertas |
| Testes | build/lint/tsc + screenshots | idem | + Vitest + Playwright E2E | + integração, contrato |
| CI | — | opcional | GitHub Actions (lint, tsc, test, build) | + deploy previews, checks de segurança |

Não adicione o que não usa. Se um problema pede uma lib (modal, focus trap), pese **extrair um hook próprio** antes de adicionar dependência. Cada dependência extra: justificativa em uma linha; confirme que o pacote existe e é o correto (cuidado com nomes parecidos).

## 4. Notas sobre Next.js 16.x

- Turbopack é o bundler padrão; o React Compiler está estável; `middleware.ts` foi substituído por `proxy.ts` (há codemod: `npx @next/codemod@canary upgrade latest`). Leia o guia de upgrade antes de migrar.
- Cache é explícito (Cache Components). Páginas de marketing: estático/ISR; dinâmico só onde precisa.
- **Nunca use `proxy`/middleware como única camada de autorização** (vide CVE-2025-29927). Autorize em cada action e route handler.
- Node: use uma versão LTS suportada pela versão do Next.

## 5. Hospedagem e custo

- O plano gratuito (Hobby) da Vercel é para uso pessoal/não comercial; para site de cliente que gera receita confira os termos atuais (plano pago ou outra hospedagem). Isso entra no orçamento e na proposta.
- **Alternativa para cliente pagante:** Cloudflare Pages na conta do próprio cliente, com domínio `.com.br` no nome dele (decisão tomada em projetos de barbearia; confirme os termos atuais e se o app roda nesse runtime).
- **Multi-domínio:** um repo pode servir hosts diferentes por roteamento por host (`/admin` retorna 404 no segundo host). Após trocar de domínio, **confira as envs**: variável antiga apontando para o domínio errado causa CORS.
- Confira a região das funções (`X-Vercel-Id` mostrou `gru1::iad1`: função longe do banco ou do usuário custa latência).
- Não dê push direto na `main` sem saber o que isso dispara no deploy. Branch criada da `main` antiga: faça `cherry-pick` na branch certa para evitar conflito em `next.config.ts`.
- Considere lock-in (Edge/KV proprietários), limites de funções/banda e onde ficam os dados (LGPD).
- Domínio, DNS e e-mail transacional (SPF/DKIM/DMARC) são parte da entrega, não detalhe.

## 6. Decisões: como decidir
1. Liste 2–3 alternativas reais. 2. Critérios (atributos de qualidade, custo, curva, risco). 3. Escolha a mais simples que atende. 4. Se for cara de reverter (N2+), ADR de 10 linhas. 5. Registre o gatilho que faria revisitar ("se passar de X usuários / se o cliente pedir login").

## 7. Integrações comuns
WhatsApp (link click-to-chat), agenda (Calendly/Cal.com), CRM/planilha via webhook, Meta Pixel/GA4 (**só após consentimento** — ver `08`), mapas (embed leve, carregue sob demanda).
## 8. IA dentro do produto (N3; vale para qualquer feature com LLM)

- **A IA nunca calcula o que precisa estar certo** (imposto, limite, preço, saldo). Um **motor determinístico** calcula; a IA só extrai (texto/foto/áudio → campos) e explica. Respostas verificáveis.
- **Só afirma o que está numa base com fonte e data** (`kb/`). Sem base: "não tenho fonte confiável". Mudança em `kb/` exige revisor com o **texto oficial aberto** (uma revisão assim achou 3 erros jurídicos). Notícia é pista, não fonte. Saudação é tratada sem chamar a IA (senão recebe o aviso de "sem fonte").
- **Nada é salvo sem confirmação do usuário.** Imagem e áudio não são guardados na v1.
- **Plano gratuito de API pode usar os dados enviados:** mande só dado fictício (conta demo), com limite de tamanho de entrada e cota por usuário/global. Duas ou três cotas diferentes circulam nos chats: registre a oficial num só lugar.
- **Não treine modelo próprio** sem dados reais, prazo e ganho claro; avaliação pública com erros conhecidos vale mais que promessa.
- **Demo por visitante, não compartilhada:** conta única acumula lixo, muda o estado entre avaliadores e divide a cota de IA. Contas descartáveis ligadas por flag (ex.: `DEMO_POR_VISITANTE`), com teto de contas.
- **Mídia no navegador:** foto de câmera tem EXIF e o servidor pode rejeitar; redesenhe no `canvas` (remove EXIF e reduz o tamanho). O iPhone grava áudio em `audio/mp4`, não `webm`: não assuma o formato.
- **Avaliação de IA:** guarde perguntas de ouro e casos adversariais e cite a origem do número ("com origem em arquivo"); autoria da avaliação é de quem a fez.

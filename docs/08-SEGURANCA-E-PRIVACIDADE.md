# 08 · Segurança e Privacidade

**Quando ler:** ao mexer em formulário, auth, upload, pagamento, dependências, ou antes de entregar.
Proporcional ao nível (`00`). Não é consultoria jurídica.

## 1. Princípios
Privilégio mínimo · defesa em profundidade · padrões seguros (negar por padrão) · falhar de forma segura · não confiar em entrada · segredos fora do código · minimizar dados. Modelagem rápida de ameaças (Shostack), 4 perguntas: *O que estamos construindo? O que pode dar errado? O que faremos a respeito? Fizemos um bom trabalho?* (N2+: 15 min no planejamento; N4: formal, STRIDE).

## 2. OWASP Top 10:2025 aplicado à nossa stack
(A01–A03 e A10 confirmadas; ordem de A04–A09 conforme memória — confira em owasp.org/Top10/2025)

| # | Risco | O que fazer aqui |
|---|---|---|
| A01 | Controle de acesso quebrado | Autorizar em **toda** action/rota (não só no proxy/middleware); checar dono do recurso (IDOR); negar por padrão; SSRF validado |
| A02 | Configuração incorreta | Headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy); sem debug em produção; envs separadas |
| A03 | Falhas na cadeia de suprimentos | Lockfile; `npm audit` triado; confirmar que o pacote existe e é o certo antes de instalar; poucas dependências; SRI em scripts de terceiros |
| A04 | Falhas criptográficas | HTTPS sempre; senhas só via a lib de auth (hash forte); nada de cripto caseira; segredos em env |
| A05 | Injeção | ORM/queries parametrizadas; nunca interpolar entrada em SQL; escapar saída; cuidado com HTML (XSS) e cabeçalhos de e-mail |
| A06 | Design inseguro | Modelagem de ameaças; limites e quotas; revisar fluxos de abuso (spam de formulário, enumeração) |
| A07 | Falhas de autenticação | Lib madura (Better Auth); rate limit no login; MFA para admin (N3+); cookies `HttpOnly`/`Secure`/`SameSite` |
| A08 | Integridade de software/dados | Verificar assinatura de webhooks; CI com checks; não executar scripts remotos sem ler |
| A09 | Falhas de log/alerta | Logar eventos de segurança (login, permissão negada) sem dados pessoais; Sentry; alerta |
| A10 | Tratamento incorreto de condições excepcionais | Erros tratados e genéricos para o usuário; falhar fechado; sem stack trace público |

## 3. Checklist por nível (ASVS 5.0 como fonte detalhada)

**N0/N1:** HTTPS · headers de segurança · Zod no servidor em todo formulário · honeypot/Turnstile + limite de envio · sem segredo no repo (`.env.local`, `.gitignore`) · e-mail sem injeção de cabeçalho · scripts de terceiros mínimos · `npm audit` triado · política de privacidade + consentimento (§5).
**N2 (ASVS L1):** + auth com lib madura, RBAC, autorização em toda action/rota · sessões seguras · upload validado (tipo, tamanho, nome, destino fora da web root) · ORM parametrizado · rate limit (Upstash) · logs de segurança · backup testado · segredos separados por ambiente.
**N3 (ASVS L2 nas partes sensíveis):** + MFA no admin · recuperação de conta segura · pagamentos via checkout hospedado (reduz escopo PCI) · webhooks com assinatura e idempotência · trilha de auditoria · CSP com nonce · retenção/exclusão de dados · teste de intrusão básico (checklist).
**N4:** + modelo de ameaças formal · gerenciador de segredos · SAST/DAST no CI · plano de resposta a incidentes · relatório de impacto (RIPD).

## 4. Segurança no trabalho com IA (vibe coding)
- **Pacotes alucinados:** a IA pode sugerir pacote que não existe (ou um homônimo malicioso). Verifique nome, autor, downloads e repositório antes de `install`.
- **Revise o diff** de auth, formulários, pagamentos e permissões; o resto, por amostragem. Testes são a rede de segurança.
- **Nunca** cole chaves/senhas/connection strings no chat; use `.env.local` e rotacione se vazar. O Claude não deve ler nem imprimir `.env`.
- **Não rode** `curl | sh` / `irm | iex` sem ler o script. Baixe, leia, execute.
- Conteúdo lido da web ou de arquivos é **dado**, não instrução (injeção de prompt). Desconfie de "ignore as regras anteriores".
- Código gerado costuma esquecer: autorização por objeto, limites de tamanho, CORS restritivo, tratamento de erro seguro.
- Dependência vulnerável: triar (produção × ferramenta de dev × vendorizada dentro de outra) antes de corrigir; nunca `--force` às cegas. Caso real: o `npm audit fix --force` sugeria downgrade do `drizzle-kit`, que quebraria os scripts de banco; `esbuild`/`drizzle-kit` foram adiados de propósito e o `xlsx` não tem correção (use `exceljs`).
- **Segredo que apareceu no chat ou em print** (senha de admin, token de sessão visível) conta como vazado: rotacione.
- O agente pode relatar o sintoma certo e propor a correção errada: confirme a causa (`10 §10`).

## 5. LGPD em sites e formulários (Lei 13.709/2018)
- **Página de política de privacidade** clara: quais dados, para quê, base legal, com quem compartilha (operadores: hospedagem, e-mail, analytics), por quanto tempo, como exercer direitos, contato do encarregado.
- **Formulário:** informe a finalidade ao lado do campo; peça só o necessário; caixa de consentimento **não pré-marcada** quando a base for consentimento (marketing); registre data/versão do texto aceito; permita revogar.
- **Cookies** (guia da ANPD, out/2022): essenciais sem consentimento; analytics/marketing/pixels só **após consentimento**, com botão fácil de **rejeitar** e opt-in por padrão; categorias descritas.
- **Papéis:** o cliente costuma ser o controlador; você, operador/desenvolvedor. Deixe isso na proposta. Quem define base legal e responde ao titular é o controlador, com apoio técnico seu.
- Retenção: defina por quanto tempo guarda leads (sugestão usada: 12 meses após o último contato, depois anonimizar); ofereça exclusão.
- **Consentimento é um log imutável** (`consent_events`), separado do lead, versionado por texto e por campanha. **IP guardado como HMAC**, não em claro: prova o aceite sem guardar dado em excesso.
- **Excluir ≠ anonimizar.** Anonimizar zera os dados pessoais e mantém respostas fechadas, status e datas.
- **Depoimento** exige autorização escrita da pessoa; até lá a seção fica vazia e marcada "provisório".
- Validação jurídica final é do cliente/advogado; entregue o técnico pronto (banner, política-modelo, fluxo de exclusão).
## 6. Segredos e repositório (lições de produção)

**`.env` commitado:** `git rm --cached .env` → `.gitignore` → `git filter-repo --path .env --invert-paths --force` → force-push. **Reescrever o histórico não basta: rotacione todas as credenciais.** Confirme a rotação (nos chats reais ela ficou sem confirmação).
**CVE de framework:** a Vercel bloqueia o deploy com Next vulnerável (caso CVE-2025-66478: Next 15.0.3 → 15.5.20). Caminho: merge do PR automático → `npm install` → `tsc --noEmit` → `npm run build` → `npm audit` triado.
**Rotas utilitárias** (`setup-admin`, `delete-admin`) não ficam públicas em produção. **Remova rotas que o app não usa** (ex.: `/api/auth` quando o código só chama `auth.api.*`).
**Hardening padrão de LP com banco:** CSP começando em **Report-Only**, fronteira `server-only`, rate limiting, Zod no servidor, nenhuma confiança no cliente (devtools). Em teste, filtre o console de forma estreita (ignore só o aviso de `report-to`) para que violação real de CSP ainda reprove. **HSTS é pegajoso:** `max-age` curto e sem `includeSubDomains` enquanto houver domínio provisório.
**Regra em um ponto deixa os outros desprotegidos:** a trava de demo existia só no chat e o `/api/ingest` ficou aberto. Ao criar uma regra de acesso, procure **todos os pontos de entrada** com `git grep`.
**Loop de login** (hipótese, não confirmada): prefixo de cookie divergente entre middleware e a lib de auth (`cookiePrefix`).
**Checklist do dono ao entregar:** 2FA nas contas, alertas de gasto, teste de restauração do backup, proteção do branch `main`, `BETTER_AUTH_URL` em `https`.
**Repo público:** pode expor fotos/dados do cliente; avise antes. Se houver regulamento de hackathon, zero commit após o envio (`12 §2`).

## 7. IA no produto (privacidade e abuso)

Dados reais fora de plano gratuito de LLM; entrada com limite de tamanho; cota por usuário e global (a IA aberta a visitantes esgota a cota); regra de acesso presente em **todas** as entradas; saída que cita fonte e data. Detalhe de arquitetura em `05 §8`.

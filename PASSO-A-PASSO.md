# PASSO-A-PASSO — Minha Linha (copiar e colar)

> Atualizado em 09/12/2026. Nome novo: **Minha Linha** (antes "Boa Linha"). Slug: `minha-linha`.
> ⚠ O Claude Design fecha em **14/12/2026**: exporte tudo antes.
> Regras: nenhuma chave no chat nem em arquivo versionado · custo zero · repositório PÚBLICO só com docs genéricos.

---

## 0. Antes de tudo: confira o nome (10 min, você mesmo)

Pesquisa na web (09/12/2026) não achou app com o nome "Minha Linha" (existe o "Minha Coleta e Entrega", da TOTVS, que é outro nome). Estas três consultas eu não consigo fazer daqui:

1. **INPI (marca)** — https://busca.inpi.gov.br/pePI/ → "Marcas" → "Continuar" → pesquise `MINHA LINHA` com "Radical" marcado (e depois também só `LINHA`, para ver marcas parecidas na classe 9 e 42). Veja se existe pedido ou registro **vivo** nas classes **9** (software/app) ou **42** (serviços de software). Se aparecer só em outras classes (bar, roupa, etc.), tudo bem.
2. **Domínio** — https://registro.br → digite `minhalinha.com.br` (e `minhalinha.app`). Se estiver livre, registre (cerca de R$ 40/ano; é o único gasto opcional, pode esperar).
3. **Empresas (CNPJ)** — https://cnpja.com → pesquise `minha linha`. Empresa com esse nome em outro ramo não impede; preocupe-se só se for software ou logística.

Se o INPI mostrar "Minha Linha" vivo na classe 9 ou 42, pare e me avise: escolhemos outro nome.

---

## 1. Criar o repositório no GitHub

Em https://github.com/new :

- **Owner:** `ArthurSenna25`
- **Repository name:** `minha-linha`
- **Description:** `Minha Linha — monta a melhor rota do dia para motoristas de coleta e entrega (PWA mobile-first)`
- **Visibility:** Public
- **NÃO marque** "Add a README", **NÃO** escolha .gitignore, **NÃO** escolha licença (sem licença = todos os direitos seus; ninguém pode copiar e vender legalmente).
- Clique **Create repository**.

Depois de criar: **Settings → Advanced Security** (ou "Code security") e ative:
- [ ] Dependabot alerts
- [ ] Secret scanning
- [ ] Push protection (bloqueia o push se uma chave escapar)

---

## 2. Terminal (PowerShell no Windows)

Cole **uma linha por vez**. Troque só os dois caminhos marcados com `TROQUE`.

```powershell
mkdir C:\Projetos -Force
cd C:\Projetos
git clone https://github.com/ArthurSenna25/minha-linha.git
cd minha-linha
Copy-Item -Recurse C:\TROQUE\caminho\docs-kit\docs .\docs
Expand-Archive "$HOME\Downloads\MinhaLinha-planejamento.zip" -DestinationPath C:\temp\minha-linha-plan -Force
Copy-Item -Recurse -Force C:\temp\minha-linha-plan\minha-linha\* .
dir
claude
```

O `dir` deve mostrar `CLAUDE.md`, `LEIA-PRIMEIRO.md`, `PASSO-A-PASSO.md` e a pasta `docs`. Se o zip estiver em outra pasta, troque `$HOME\Downloads`.

---

## 3. Claude Code — fase F2a (setup + instalação)

Antes: confira que a raiz tem só `CLAUDE.md`, `LEIA-PRIMEIRO.md`, `PASSO-A-PASSO.md`, `CHANGELOG-v5.md`, `docs/` e `.git/` (sem `boa-linha/`, `_ambiente-global/` nem `LEIA-ME.md`). Abra o PowerShell em `C:\dev\minha-linha`, rode `claude`, aperte **Shift+Tab** até aparecer **plan mode**, digite `/model` e escolha **Opus**. Cole:

```
FASE: F2a Setup (fundação). Projeto: Minha Linha. Repositório PÚBLICO (GitHub
ArthurSenna25/minha-linha, ainda sem nenhum commit). Ambiente: Windows + PowerShell.
Leia APENAS: CLAUDE.md, docs/00-TRIAGEM-E-PROFUNDIDADE.md, docs/_projeto/PROGRESS.md
e docs/_projeto/PLANO-MESTRE.md §2, §4 e §7 (custo zero).
Proponha o plano desta fase e espere meu OK antes de executar.

OBJETIVO: projeto Next.js rodando, com qualidade e testes configurados, pronto para
receber design, banco e login nas próximas fases.

ESTADO ATUAL DA PASTA (preservar tudo, sem sobrescrever nem apagar):
CLAUDE.md, LEIA-PRIMEIRO.md, PASSO-A-PASSO.md, CHANGELOG-v5.md, docs/ (kit v5 +
docs/templates/ + docs/_projeto/). Se aparecer boa-linha/, _ambiente-global/ ou
LEIA-ME.md, PARE e me avise (são sobras que não podem ir para o repo público).

FAÇA:
0. git status e listagem da raiz para confirmar o estado acima.
1. Conferir node -v (Node 24 LTS ou o mínimo exigido pelo Next atual) e pnpm -v.
2. create-next-app@latest NÃO roda numa pasta com CLAUDE.md e outros arquivos:
   gere numa pasta temporária FORA do repo (ex.: C:\dev\_tmp-minha-linha) com
   pnpm, TypeScript strict, Tailwind v4, App Router, ESLint, sem src/, alias @/*.
   Depois copie para a raiz SEM sobrescrever arquivos existentes. Se o template
   trouxer CLAUDE.md/AGENTS.md: NÃO troque o nosso CLAUDE.md; mantenha AGENTS.md
   e mostre como integrar (ex.: 1 linha @AGENTS.md no nosso CLAUDE.md) antes de
   editar. O README.md do template vira um README curto em português, genérico
   (o que é o app, stack, como rodar), sem nome de empresa, cidade ou pessoa.
   Apague a pasta temporária no fim.
3. Ler AGENTS.md e node_modules/next/dist/docs antes de gerar código.
4. .gitignore ANTES do 1º commit: o do template + .env*, !.env.example,
   .claude/settings.local.json, dados-reais/, *.m4a, *.zip, test-results/,
   playwright-report/.
5. .env.example só com NOMES das variáveis (sem valores): GEOAPIFY_API_KEY,
   NEXT_PUBLIC_GEOAPIFY_BROWSER_KEY, GOOGLE_GENERATIVE_AI_API_KEY, DATABASE_URL,
   UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, BETTER_AUTH_SECRET, BETTER_AUTH_URL.
6. shadcn init (nenhum componente ainda).
7. Vitest (lógica pura) e Playwright (chromium + webkit, viewports 360x800 e 390x844),
   cada um com 1 teste de fumaça passando. Scripts no package.json: dev, build,
   lint, typecheck (tsc --noEmit), test, test:e2e. Se mudar o nome de algum
   comando, atualize a linha "Comandos" do CLAUDE.md.
8. Pastas vazias com README de 1 linha: lib/rota, lib/geo, lib/ia, lib/db.
9. app/manifest.ts básico (name e short_name "Minha Linha", display standalone,
   lang pt-BR); ícones provisórios simples.
10. Página inicial provisória "Minha Linha — em construção", mobile-first, sem
    estilo final (o visual vem do Claude Design).
11. GitHub Actions mínimo: lint + typecheck + test + build em push e PR.
12. Antes do commit: git status e git grep por padrões de segredo (AIza,
    postgres://, postgresql://, BETTER_AUTH_SECRET=, _TOKEN=) e pelos nomes que
    não podem ir ao repo público. Mostre o resultado e espere meu OK.
13. Commits pequenos e descritivos (1º: docs + configuração; depois: app) e push
    para a main.

FORA DE ESCOPO: banco, Drizzle, Better Auth, IA, mapas, telas reais, tokens de design,
deploy na Vercel, qualquer serviço que precise de chave ou que possa gerar custo.
REGRAS: uma dependência por vez, confirmando nome e versão no npm; nada de pacote pago;
nunca criar, abrir ou ler .env.local nem qualquer arquivo de chave; não editar
docs/ além de docs/_projeto/PROGRESS.md.
PRONTO QUANDO: pnpm lint, typecheck, test, test:e2e e build passam; Actions verde no
GitHub; nenhum segredo nem dado real no repositório.
AO TERMINAR: liste o que NÃO foi verificado, atualize docs/_projeto/PROGRESS.md
(≤ 15 linhas na seção da fase) e pare.
```

Quando ele mostrar o plano, leia e responda `ok, pode executar`. Ele vai parar de novo antes do commit (passo 12): confira a lista e responda `ok`.

---

## 4. Claude Design — prompts A e B

Antes: tenha 1 foto do papel da lista (dados borrados) e 2 prints do Waze do motorista-piloto, para anexar se quiser. Cole o **A**, espere terminar, depois cole o **B**. Não escolha a direção ainda: traga as 3 para a gente olhar junto. Os prompts C a F estão em `docs/_projeto/PROMPT-CLAUDE-DESIGN.md`.

### Prompt A · Design system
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


### Prompt B · Três direções da tela "Em rota"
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


---

## 5. Depois (contas, enquanto o resto roda)

Siga `docs/_projeto/SETUP-CONTAS-E-CHAVES.md` nesta ordem: Supabase (projeto `minha-linha`, região São Paulo), Upstash, IA no Google AI Studio (projeto `minha-linha-ia`, **sem faturamento**) e o Geoapify (https://myprojects.geoapify.com, plano Free, **sem cartão**; já feito em 09/12/2026). O Google Maps foi **descartado** porque pedia cartão e pré-pagamento (ADR-007). **Regra máxima: se qualquer tela pedir cartão, pare.** Guarde as chaves num gerenciador de senhas; elas só vão para o `.env.local` na F2b.

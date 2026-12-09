# Prompt de diagnóstico de bug (use antes de pedir correção)

Regra: **erro real primeiro, teoria depois.** Sem console/Network/log, a causa fica sem confirmação.

```
BUG: [sintoma em 1 frase] · ONDE: [página/aparelho/navegador/versão] · QUANDO: [a frio? após gesto? só em produção?]
EVIDÊNCIA: [erro exato do console/Network/log, ou "vou colar em seguida"]
PASSO 0 (somente leitura): mapeie as ocorrências relevantes (ex.: rg/Graphify) e liste arquivos e linhas. Não edite.
PASSO 1: proponha a causa raiz e **como você a provaria** (medição, log, teste). Espere meu OK.
PASSO 2: corrija arquivo por arquivo, com teste/medição a cada passo. FORA DE ESCOPO: [  ]
PRONTO QUANDO: [comportamento] reproduzido como corrigido em [aparelho/ambiente]; tsc/lint/build ok;
LISTE O QUE NÃO FOI VERIFICADO (ex.: aparelho real, produção, webkit).
```
Se o agente propuser um hook/ajuste que já existe e não resolveu, pare: a causa provavelmente é outra (`10 §10`).

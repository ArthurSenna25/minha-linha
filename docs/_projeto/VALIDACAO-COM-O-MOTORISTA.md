# Fase 0 — Validação com o motorista-piloto (antes de qualquer código)

Objetivo: confirmar as premissas que mudam a arquitetura e medir o "antes" para provar o ganho depois. Duração: 1 conversa de 30 min + 1 dia de registro + 1 spike de 1 sessão.

## 1. Conversa (30 min, ouça mais do que fale)
Perguntas que mudam decisões (anote as respostas no PROGRESS.md):
1. Como você recebe a lista do dia? (papel impresso, app da empresa, WhatsApp, ligação) **Tire foto de um papel real** (borre nomes e telefones).
2. Quantas paradas num dia normal? E num dia cheio? (> 25 muda o ADR-003)
3. Quantas são entregas e quantas coletas? Coleta tem hora? (ex.: "só depois das 14h", "empresa fecha 17h")
4. Você faz entregas primeiro e coletas depois, ou mistura? Por quê? (capacidade do caminhão)
5. Sai sempre da base em Lins e volta para ela? Atende quais cidades?
6. Coleta nova aparece no meio do dia? Com que frequência? Quem avisa e como?
7. Hoje, como decide a ordem? Quanto tempo leva? Já errou e teve que voltar?
8. Que caminhão é (porte)? Já entrou em rua onde não cabia?
9. Usa Waze ou Maps? Android ou iPhone? Plano de dados aguenta?
10. A empresa tem regra sobre usar app próprio com a lista? Quem é o supervisor? (risco R1)
11. O que faria você largar o app no primeiro dia?
12. Se desse certo, quantos colegas usariam? Eles pagariam algo? A unidade se interessaria?

## 2. Registro de 1 dia real (o "antes")
Planilha simples (ou áudio dele no fim do dia): hora de saída e de volta · nº de paradas feitas/não feitas · km do hodômetro · tempo gasto montando a ordem · a ordem que ele fez. Isso vira a base de comparação do piloto e o caso de teste da otimização.

## 3. Teste do Spoke (antigo Circuit), 1 dia
Instalar o plano grátis (até 10 paradas), montar metade da linha nele. Perguntar: o que foi fácil? onde travou? o que faltou? Isso mostra onde ser melhor.

## 4. Spike técnico (1 sessão do Claude Code, em pasta descartável)
Com chaves de teste e dados reais anonimizados:
- **Geocodificação:** 30 endereços reais da região (do papel, de **todas as cidades** onde ele entrega, não só Lins) no Geocoding do Geoapify com filtro BR e viés para a base (script pronto em `spike/geoapify/`). Conferir no mapa: certo / aproximado / errado. **Meta ≥ 90% certo.**
- **Extração:** 3 listas reais (1 foto, 1 áudio dele falando, 1 texto) no modelo Flash com esquema Zod. **Meta ≥ 95% das paradas certas** (tipo + endereço + cidade).
- **Otimização:** a ordem do dia registrado vs. a ordem otimizada (km/tempo pela matriz de distâncias do Geoapify, ADR-007). Anotar a diferença: é a primeira evidência de valor.

## Gate da F0
Seguir para F1 só se: spike nas metas **e** motorista-piloto quer usar **e** R1 sem bloqueio conhecido. Se a geocodificação falhar, o próximo passo é investigar o tipo de endereço que falha (rural, rodovia, distrito) antes de qualquer tela.

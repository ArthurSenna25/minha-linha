# Relatório de testes — 15/12/2026 (app no ar)

Escopo: segurança externa, banco, bundle, tempo de resposta e conferência de telas no Chrome logado. Não cobre: celular real, Waze/Maps, GPS, áudio/foto reais, Lighthouse completo.

## Achados
| Grav. | Achado | Ação |
|---|---|---|
| Média | Funções da Vercel rodavam em iad1 (EUA) e o banco está em sa-east-1: cada consulta cruzava o continente (chamadas de API levaram 0,6–2 s). | `vercel.json` com região gru1 (grátis na Hobby). Medir de novo após o deploy. |
| Média | Sem cabeçalhos de segurança (nosniff, anti-iframe, referrer). | Adicionados em `next.config.ts`. CSP completa fica no Backlog (precisa liberar tiles do Geoapify). |
| Baixa | `/design` (página interna) é pública. Sem dados reais. | Backlog: esconder em produção. |
| Baixa | Sem `robots.txt`. | Backlog. |

## O que está OK
- Rotas protegidas (/inicio, /ajustes, /linha/*) redirecionam para /entrar sem login; APIs (/api/extrair, geocodificar, ponto, tiles) devolvem 401 sem sessão.
- Com sessão: entradas vazias/inválidas dão 400 com mensagem em português; tile fora do intervalo dá 400.
- Supabase: RLS ligado nas 11 tabelas, sem política, `anon` sem acesso (consulta direta ao catálogo). Advisor de segurança só traz INFO ("RLS sem política"), intencional.
- Bundle público (11 JS): nenhuma chave, URL de banco ou token encontrados.
- HSTS ativo. Botões da tela "Nova linha": 56–64 px de altura, largura total, idioma pt-BR.

## Não verificado
Limite de uso por usuário sob carga, injeção via texto da IA (código valida com Zod; teste real de prompt-injection pendente), telas em 360/390 no aparelho real.

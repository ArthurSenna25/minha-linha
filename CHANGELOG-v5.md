# v4 → v5 (dez/2026)

Fonte: resumos de aprendizados de dois conjuntos de chats (projetos freelance de LPs/sites e hackathon em equipe). Só entrou o que é útil em projetos futuros e tem evidência nos relatos. O que ficou "sem resposta" não entrou como fato.

| Arquivo | O que entrou |
|---|---|
| 00 | §9 válvula de escopo; §10 demo × real; exemplo de PWA com IA no N3 |
| 01 | prévia em privado; fases com teste em iPhone/produção; "correto mas feio" = faltou protótipo; checagem de repo público |
| 02 | dependência só se compensar (hook próprio); migração antes do código; gatilho de IA |
| 03 | §10 honestidade: nada inventado, promessa ≤ produto, depoimento com autorização, preço |
| 04 | anti-"site de IA" ampliado; §9 motion robusto em iOS (cold load, failsafe, pin, hash, viewport/zoom); §10 armadilhas de UI/galeria/imagem |
| 05 | §5 Cloudflare Pages, multi-domínio, CORS, região; §8 IA no produto (motor determinístico, kb com fonte, demo por visitante, EXIF, cota) |
| 06 | Supabase, Gemini, gitleaks, Dependabot, gh/worktree, Cloudflare Pages, MapLibre; tabela de vídeo/mídia |
| 07 | §9 lições: multi-campanha, migração/rollback, lazy init, planos gratuitos que pausam, validação em 3 camadas, bugs de dinheiro |
| 08 | `.env` commitado e rotação, CVE de framework, `--force`, rotas utilitárias, CSP/HSTS, `git grep` de entradas, LGPD (log imutável, HMAC, anonimizar × excluir, retenção), IA no produto |
| 09 | "liste o que não foi verificado", cold load, CLS com roda do mouse, QA em celular real, confirmar estado real |
| 10 | diagnóstico com erro real, auditoria só leitura, agente erra a correção, prompts atômicos, ~70% da janela, worktree, pegadinhas de ambiente |
| 12 (novo) | equipe/PRs, hackathon/regulamento, prospecção e preço, vídeo de demonstração |
| templates | novo `prompt-bug-diagnostico`; CLAUDE.md, PROGRESS, prompt-fase e checklist de entrega atualizados |
| _ambiente-global | seção de lições de ambiente (estado de 04/11 não reconferido) |

## Itens ainda não confirmados (marcados como hipótese nos docs)
Loop de login por `cookiePrefix`; rotação das credenciais expostas; resultado final do fix de iOS no aparelho; segunda medição de CLS; adoção real do Cloudflare Pages. Confirme no próximo projeto e promova ou remova.

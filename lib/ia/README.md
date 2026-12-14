# lib/ia — leitura da lista do dia

A IA **só extrai** (texto, áudio ou foto → paradas). Ordem, distância e tempo nunca saem daqui.

- `extrair.ts` — chama o Gemini (camada grátis, projeto sem faturamento) por `fetch`, com
  saída em JSON validada por Zod. Modelos: `gemini-3.5-flash-lite`, e `gemini-3.1-flash-lite`
  se o primeiro estiver sobrecarregado ou sem cota. `GEMINI_MODELO` troca o primeiro.
- `prompt.ts` — prompt de sistema em pt-BR (exemplos fictícios).
- `esquema.ts` — esquema da IA, da conferência e do salvamento; normalização de horário.
- `pedido.ts` — valida o que chega em `/api/extrair` (texto ≤ 20 mil caracteres, 1 áudio ou até 3 fotos, ≤ 4 MB).
- `cota.ts` — trava diária no banco (`uso_api`, provedor `gemini`): 100 chamadas/dia somando
  todos os usuários (`IA_LIMITE_DIA` muda), contadas no dia do Pacífico, quando o Google zera a cota.
  Por usuário: 15 leituras por hora (limitador do login). Cota acabou → o app oferece digitar.
- `ouro/` — listas de ouro fictícias e a pontuação. `pnpm ia:avaliar` mede com o Gemini de verdade (gasta 3 chamadas).

Áudio e foto nunca são salvos: vivem só na chamada. A camada grátis do Gemini pode usar o
conteúdo para melhorar produtos (PLANO-MESTRE §147): antes de vender, migrar (ADR-004).

# PRODUCT — Minha Linha · Nível N2 com IA no produto

1. **Objetivo e métrica:** reduzir o tempo de montar a linha do dia para < 3 min e a distância/tempo do percurso em ≥ 10% vs. a ordem manual **[hipótese]**, permitindo mais entregas e coletas por dia. Métricas em PLANO-MESTRE §9.
2. **Ação única:** "Montar minha linha" → "Iniciar".
3. **Persona:** motorista de coleta e entrega de transportadora regional (ver UX-E-USABILIDADE §1). Primeiro usuário: o motorista-piloto (transportadora regional de Lins). Depois 2–3 colegas, no máximo 10–15 simultâneos.
4. **Proposta de valor:** fale ou fotografe a lista do dia e receba a melhor ordem pronta; cada parada abre no seu Waze/Maps com 1 toque; você sempre sabe o que falta.
5. **Telas:** 13 (PLANO-MESTRE §5; detalhes em UX-E-USABILIDADE).
6. **Premissas:** PLANO-MESTRE §10.
7. **Fora de escopo (Won't, v1):** app nativo/loja · painel de gestor · multi-empresa · pagamento · rastreamento ao vivo · assinatura/foto de canhoto · integração com TMS da transportadora · navegação própria (turn-by-turn) · modo offline completo · notificações push · múltiplos veículos.

## 9. Histórias principais (critérios de aceite)

- **H1 Montar por voz.** Como motorista, quero falar minha lista de uma vez para não digitar cada endereço. *Dado* que gravei "entrega na Rua X 120 centro, coleta na Av. Y 45 em Promissão", *quando* solto o botão, *então* em ≤ 10 s vejo 2 cartões com tipo, endereço e cidade corretos.
- **H2 Montar por foto.** *Dado* uma foto legível do papel, *então* as paradas impressas aparecem como cartões, com observações (nota, cliente) separadas do endereço.
- **H3 Conferir.** *Dado* uma parada com localização aproximada, *então* ela aparece amarela com "Confirme no mapa" e o botão "Montar a linha" avisa quantas faltam.
- **H4 Melhor ordem.** *Dado* paradas confirmadas, ponto de partida e base, *quando* toco "Montar a linha", *então* em ≤ 10 s vejo mapa numerado, km e tempo totais e a economia vs. a ordem original.
- **H5 Ajustar à mão.** Posso fixar uma parada como primeira/última ou arrastar para reordenar; a linha recalcula km/tempo.
- **H6 Ir para a próxima.** *Dado* que estou em rota, *quando* toco "Abrir no Waze", *então* o Waze abre navegando até a parada (por coordenada).
- **H7 Concluir.** *Quando* toco "Feito", a parada fica concluída, aparece "Desfazer" por 5 s e a próxima vira a atual; o progresso atualiza.
- **H8 Não deu.** Escolho um motivo em 1 toque; a parada vai para "não feitas" do dia.
- **H9 Pular.** A parada vai para o fim da linha e posso recalcular a partir de onde estou.
- **H10 Nova parada no meio do dia.** Falo o endereço; o app sugere a melhor posição entre as restantes e eu confirmo.
- **H11 Retomar.** *Dado* que o celular fechou o app enquanto eu usava o Waze, *quando* reabro, *então* estou na mesma parada, sem perder nada.
- **H12 Fim do dia.** Vejo feitas/não feitas (com motivo), km estimado, tempo; compartilho um texto no WhatsApp.

## 10. Requisitos (MoSCoW)

### Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-01 | Login usuário+senha; contas criadas pelo admin (script/seed) | Must |
| RF-02 | Entrada por texto (colar/digitar; aceita ditado do teclado) | Must |
| RF-03 | Entrada por áudio gravado (MediaRecorder; aceita `audio/mp4` do iPhone e `webm`) | Must |
| RF-04 | Entrada por foto (1–3 imagens; redesenhar em canvas para tirar EXIF e reduzir) | Should |
| RF-05 | Extração por IA → JSON validado por Zod: tipo, cliente, endereço, número, bairro, cidade, observação, horário (se houver) | Must |
| RF-06 | Tela de conferência editável; nada segue sem confirmação | Must |
| RF-07 | Geocodificação Geoapify (ADR-007) com filtro de país BR e **viés** para a base (sem restringir a Lins: entregas em várias cidades da região; a cidade vem do texto); classificar qualidade (exata/aproximada) | Must |
| RF-08 | Confirmação por pin arrastável no mapa; salva como `confirmada_manual` | Must |
| RF-09 | Agenda de endereços confirmados (reuso automático para clientes recorrentes) | Should |
| RF-10 | Otimização: origem = GPS ou base; destino = base (configurável); ordem calculada pelo nosso `otimizar()` (vizinho mais próximo + 2-opt sobre matriz de distâncias do Geoapify, ADR-007) | Must |
| RF-11 | Comparação com a ordem original (km/tempo) | Should |
| RF-12 | Fixar primeira/última; reordenar à mão; recalcular | Should |
| RF-13 | Modo rota: parada atual, link Waze/Maps por coordenada, Feito/Não deu/Pular, Desfazer 5 s, progresso | Must |
| RF-14 | Persistência imediata local + servidor; fila de reenvio sem sinal; retomada | Must |
| RF-15 | Nova parada no meio do dia por voz, com sugestão de posição | Should |
| RF-16 | Recalcular a partir da posição atual | Should |
| RF-17 | Fim do dia: resumo + compartilhar texto (Web Share API / link wa.me) | Should |
| RF-18 | Histórico de linhas | Could |
| RF-19 | Ajustes: app de navegação, base, ponto de partida | Must |
| RF-21 | Modo manual quando a cota do dia acabar ou a IA falhar: digitar/colar paradas, ordem à mão, links do Waze por endereço | Must |
| RF-22 | Contador de chamadas por dia (geocodificação, otimização, IA) registrado no banco | Must |
| RF-20 | Route Planner do Geoapify (ou VROOM) como 2ª implementação do `otimizar()` (janelas de horário) | Won't (v1) — só se a F0 exigir |

### Não funcionais
| ID | Requisito |
|---|---|
| RNF-01 | Usabilidade: critérios de UX-E-USABILIDADE §2 em todas as telas; teste com o motorista-piloto antes de aprovar |
| RNF-02 | Desempenho: extração ≤ 10 s para 25 paradas; otimização ≤ 10 s; LCP ≤ 2,5 s em 4G |
| RNF-03 | Compatibilidade: Android Chrome e iPhone Safari (navegador e instalado), larguras 360–430 px; desktop só funcional |
| RNF-04 | Confiabilidade: nenhum estado perdido ao alternar com Waze/Maps (teste de campo) |
| RNF-05 | Segurança: ASVS L1; autorização por dono em toda rota/action (linha e parada pertencem ao usuário); chaves restritas; rate limit em IA e mapas |
| RNF-06 | **Custo zero garantido — REGRA MÁXIMA: sempre gratuito, sem cartão; se algo pedir cartão, parar** (ADR-005 revista pela ADR-007): nenhuma conta com cartão; contador diário de créditos do Geoapify cortando antes de 3.000/dia; IA em projeto sem faturamento; ao bater cota, o app degrada para modo manual com mensagem clara, sem quebrar o dia |
| RNF-07 | Privacidade: áudio/foto não armazenados; IA recebe só o texto da lista; camada grátis da IA só com consentimento do usuário de teste; migrar antes de colegas/venda; retenção 90 dias **[premissa]** |
| RNF-08 | Termos Geoapify/OpenStreetMap: atribuição "Powered by Geoapify" + "© OpenStreetMap" sempre visível; guardar coordenada só quando confirmada pelo motorista (regras de armazenamento do Geoapify **[hipótese: conferir nos termos]**) |

## 11. Modelo de dados
PLANO-MESTRE §6.

## 12. Riscos e ADRs
PLANO-MESTRE §11 · ADRS.md.

**Triagem aprovada:** Nível N2 (+ IA) · [data do seu OK] · sobe para N3 se: multi-empresa, painel de gestor, cobrança ou dados de pessoa física em volume.

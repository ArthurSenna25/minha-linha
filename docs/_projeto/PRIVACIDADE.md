# Registro de tratamento de dados (LGPD, art. 37)

O que a tela `/privacidade` diz, com o motivo e onde está no código. Mudou dado, prazo ou serviço: mude aqui, na tela e suba `PRIVACIDADE_VERSAO` (`lib/privacidade/regras.ts`); o app mostra o aviso de novo a todos.

Texto escrito por quem desenvolve, **sem revisão de advogado**. Revisar antes do primeiro contrato.

## Papéis
- Motorista que usa por conta própria: quem mantém o app é o controlador.
- Empresa: ela decide sobre as linhas que manda (controladora); o app trata por ela (operador). Falta o contrato de tratamento de dados, a fazer antes do primeiro cliente.

## Dados, motivo e prazo
| Dado | Para quê | Base legal proposta | Prazo | Onde apaga |
|---|---|---|---|---|
| Nome, usuário, senha em hash, base de saída | conta e rota | execução do serviço | até excluir a conta | `lib/auth/excluir.ts` |
| Dia do último uso | avisar acesso parado | legítimo interesse (segurança) | até excluir a conta | idem |
| Linha própria (cliente, endereço, observação) | seguir o dia | execução do serviço | 3 dias ao abrir o app; 90 dias no máximo | `faxina()` |
| Linha da empresa | seguir e acompanhar o dia | contrato com a empresa | 90 dias; depois só números por cidade | `privado.limpar_dados_da_empresa()` |
| Endereço confirmado | não procurar de novo | execução do serviço | 1 ano sem confirmar | `faxina()` |
| Endereço procurado no mapa (sem dono) | economizar consultas | legítimo interesse | 90 dias sem uso | `faxina()` |
| Registro de segurança (IP só em código) | investigar invasão | legítimo interesse (segurança) | 6 meses | `faxina()` |
| Quem dirigiu qual veículo | multa e sinistro | legítimo interesse da empresa | 1 ano após devolver | `privado.limpar_dados_da_empresa()` |
| Vencimento de CNH, toxicológico e curso (só a data) | avisar o vencimento | obrigação legal da empresa | até sair da empresa | gatilho `solta_frota` |
| Convite não aceito | convidar | legítimo interesse | 30 dias após vencer | `faxina()` |
| Cópia de segurança cifrada (tudo, menos sessões) | recuperar o banco | legítimo interesse (segurança) | 30 dias; some quando a próxima é feita | `scripts/copia.ts` |
| Foto e áudio da lista | ler a lista | consentimento | não são gravados | `/api/extrair` |

## Quem recebe
| Serviço | Recebe | Observação |
|---|---|---|
| Supabase (São Paulo) | o banco | operador |
| Vercel (funções em São Paulo) | o tráfego | operador |
| Upstash | usuário ou conta e IP de cada tentativa | contador que zera em até 1 hora |
| Geoapify (Alemanha e Finlândia) | endereço, sem nome | fora do Brasil |
| Google Gemini, versão grátis | texto, foto ou áudio da lista | só com autorização; lista da empresa não vai |
| Have I Been Pwned | 5 letras do hash da senha nova | não identifica ninguém |

## Direitos
Cópia (`/api/meus-dados`), autorização da IA e exclusão ficam em `/ajustes/privacidade`. Correção e pedido de cliente de entrega vêm pelo contato da página (`CONTATO_PRIVACIDADE`).

## Cópia de segurança
Fica só no computador de quem mantém o app. Ao restaurar, excluir de novo quem pediu exclusão depois da data da cópia. Se parar de fazer cópias, apagar a pasta à mão.

## Em aberto
1. Os termos do Gemini grátis dizem para não enviar dado pessoal. A autorização do motorista não cobre o cliente da entrega. Decidir antes de uma empresa usar.
2. Contrato de tratamento de dados com a empresa.
3. Nome e canal do encarregado.
4. Se houver incidente com risco: avisar a ANPD e as pessoas em 3 dias úteis (Resolução CD/ANPD 15/2024).

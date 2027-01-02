/** Aviso de privacidade (ADR-016). Mudou o que se coleta, com quem se divide ou por quanto tempo se guarda: some 1 e o app avisa todo mundo de novo. */
export const PRIVACIDADE_VERSAO = 1;
export const PRIVACIDADE_DATA = "2 de janeiro de 2027";

/** Linha que o motorista montou e nunca mais abriu o app: depois disso a faxina diária apaga. */
export const DIAS_LINHA_PROPRIA = 90;
export const LIMITE_MEUS_DADOS = { max: 5, janelaSeg: 60 * 60 } as const;
export const LIMITE_EXCLUIR = { max: 5, janelaSeg: 15 * 60 } as const;

/** Nome que fica no lugar do de quem excluiu a conta, no que é da empresa. */
export const NOME_EXCLUIDA = "Conta excluída";

import { esquecerTodas } from "@/lib/rota/copia";

/**
 * O que fica guardado no aparelho (só no navegador). Ao sair, some o que tem
 * nome e endereço de cliente. As marcações ainda não enviadas (ml:marcas:*)
 * ficam: só têm códigos, e apagar perderia trabalho feito sem sinal.
 */
const RECADO = "ml:saindo";
const PREFIXO_RASCUNHO = "ml:rascunho:";
const APAGAR = [PREFIXO_RASCUNHO, "ml:saida"];

/** Rascunho da linha nova: cada conta tem o seu, mesmo dividindo o celular. */
export const chaveRascunhoNova = (usuarioId: string) => `${PREFIXO_RASCUNHO}nova:${usuarioId}`;

/** Os rascunhos só saem depois que o servidor confirmou a saída (a tela Entrar abriu); sem sinal nada se perde. */
export const avisarSaida = () => sessionStorage.setItem(RECADO, "1");

export function limparSeSaiu(): void {
  // Tela Entrar aberta = ninguém dentro (saiu, foi bloqueado ou a sessão venceu): a linha guardada não fica para o próximo.
  esquecerTodas();
  if (sessionStorage.getItem(RECADO) !== "1") return;
  sessionStorage.removeItem(RECADO);
  for (const k of Object.keys(localStorage)) if (APAGAR.some((p) => k.startsWith(p))) localStorage.removeItem(k);
}

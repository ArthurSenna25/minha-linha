import type { Parada } from "../esquema";
import type { Esperada } from "./listas";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Acerto campo a campo, parada por parada, na ordem da lista.
 * Campos: tipo, cidade, endereço (contém rua + número), cliente, horários e prioridade.
 * Parada faltando ou sobrando conta como erro em todos os campos dela.
 */
export function pontuar(obtido: Parada[], esperado: Esperada[]): { acertos: number; total: number; erros: string[] } {
  let acertos = 0;
  let total = 0;
  const erros: string[] = [];
  const conta = (ok: boolean, onde: string) => {
    total++;
    if (ok) acertos++;
    else erros.push(onde);
  };
  esperado.forEach((esp, i) => {
    const p = obtido[i];
    const n = `#${i + 1}`;
    conta(p?.tipo === esp.tipo, `${n} tipo`);
    conta(!!p && norm(p.cidade) === norm(esp.cidade), `${n} cidade (${p?.cidade})`);
    conta(!!p && norm(`${p.endereco}`).includes(norm(esp.endereco)), `${n} endereço (${p?.endereco})`);
    if (esp.cliente) conta(!!p && norm(p.cliente).includes(norm(esp.cliente)), `${n} cliente (${p?.cliente})`);
    conta((p?.horarioDe ?? "") === (esp.horarioDe ?? ""), `${n} horário de (${p?.horarioDe})`);
    conta((p?.horarioAte ?? "") === (esp.horarioAte ?? ""), `${n} horário até (${p?.horarioAte})`);
    conta((p?.prioridade ?? false) === (esp.prioridade ?? false), `${n} prioridade`);
  });
  for (let i = esperado.length; i < obtido.length; i++) {
    total++;
    erros.push(`#${i + 1} sobrando (${obtido[i].trecho})`);
  }
  return { acertos, total, erros };
}

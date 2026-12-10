/**
 * Mede o acerto da extração nas listas de ouro (fictícias) com o Gemini de verdade.
 * Gasta 1 chamada por lista da cota grátis. Uso: pnpm ia:avaliar
 * Nunca imprime a chave.
 */
import { extrairParadas } from "../lib/ia/extrair";
import { LISTAS_OURO } from "../lib/ia/ouro/listas";
import { pontuar } from "../lib/ia/ouro/pontuar";

async function main() {
  let a = 0;
  let t = 0;
  for (const lista of LISTAS_OURO) {
    const inicio = Date.now();
    const paradas = await extrairParadas({ tipo: "texto", texto: lista.texto });
    const r = pontuar(paradas, lista.esperado);
    a += r.acertos;
    t += r.total;
    const pct = ((100 * r.acertos) / r.total).toFixed(1);
    console.log(`${lista.nome}: ${paradas.length}/${lista.esperado.length} paradas, ${pct}% dos campos, ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
    for (const e of r.erros) console.log(`   erro: ${e}`);
  }
  console.log(`TOTAL: ${((100 * a) / t).toFixed(1)}% (${a}/${t} campos) · modelo ${process.env.GEMINI_MODELO || "padrão"}`);
}

main().catch((e) => {
  console.error("falhou:", e instanceof Error ? `${e.name}: ${e.message}` : "erro");
  process.exit(1);
});

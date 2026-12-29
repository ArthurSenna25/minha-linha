import { describe, expect, it } from "vitest";
import { adivinhar, lerBytes, montarParadas, separar } from "./importar";
import { diasDoPainel, lerHorario, podeMontarNoDia, textoDoHorario } from "./regras";

const ler = (t: string, inverter = false) => {
  const tab = separar(t);
  return montarParadas(tab, { ...adivinhar(tab), inverter });
};

describe("lista colada ou planilha", () => {
  it("Excel colado, com título", () => {
    const p = ler("Ordem\tNota\tDestinatário\tEndereço\tMunicípio\tTipo\tHorário\n1\t7001\tPadaria Amostra\tRua Quinze, 88\tPromissão\tEntrega\t\n2\t7002\tLoja Teste\t\tLins\tColeta\taté 14h\n");
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ tipo: "entrega", documento: "NF 7001", cliente: "Padaria Amostra", endereco: "Rua Quinze, 88", cidade: "Promissão" });
    expect(p[1]).toMatchObject({ tipo: "coleta", endereco: "", horarioAte: "14:00" });
  });
  it("sem título: descobre pelo conteúdo, e a primeira parada não vira título", () => {
    const p = ler("7001;Rua Quinze, 88;Padaria Amostra;Promissão\n7002;Av. Brasil, 10;Loja Teste;Lins");
    expect(p.map((x) => [x.documento, x.endereco, x.cliente, x.cidade])).toEqual([["NF 7001", "Rua Quinze, 88", "Padaria Amostra", "Promissão"], ["NF 7002", "Av. Brasil, 10", "Loja Teste", "Lins"]]);
  });
  it("CSV com aspas, vírgula dentro do campo e número em coluna separada", () => {
    const p = ler('Cliente,Logradouro,Número,Bairro,Cidade\r\n"Bazar ""Demo"", Ltda",Rua Um,12,Centro,Lins\r\n');
    expect(p[0]).toMatchObject({ cliente: 'Bazar "Demo", Ltda', endereco: "Rua Um, 12 - Centro", cidade: "Lins" });
  });
  it("coluna de volumes; o que não é um número só vai para o recado", () => {
    const p = ler("Nota\tDestinatário\tEndereço\tMunicípio\tVolumes\n7001\tPadaria Amostra\tRua Quinze, 88\tPromissão\t3\n7002\tLoja Teste\tRua Um, 1\tLins\t2 cx + 1 palete\n7003\tBazar\tRua Dois, 2\tLins\t\n");
    expect(p.map((x) => [x.documento, x.volumes, x.observacao])).toEqual([["NF 7001", 3, ""], ["NF 7002", null, "Volumes: 2 cx + 1 palete"], ["NF 7003", null, ""]]);
  });
  it("só endereços, um por linha; inverter troca a ordem", () => {
    expect(ler("Rua Um, 1\nRua Dois, 2\n\n", true).map((x) => x.endereco)).toEqual(["Rua Dois, 2", "Rua Um, 1"]);
  });
  it("aspas soltas no texto não engolem o resto da lista", () => {
    expect(ler('"Rua Um, 1\nRua Dois, 2')).toHaveLength(2);
  });
  it("arquivo salvo pelo Excel antigo mantém os acentos", () => {
    expect(lerBytes(new Uint8Array([0x50, 0x72, 0x61, 0xe7, 0x61]).buffer)).toBe("Praça");
    expect(lerBytes(new TextEncoder().encode("Praça").buffer as ArrayBuffer)).toBe("Praça");
  });
});

it.each([
  ["até 14h", "", "14:00", "até 14h"],
  ["10h", "10:00", "", "às 10h"],
  ["9h às 11:30", "09:00", "11:30", "9h às 11:30"],
  ["das 8 às 12", "08:00", "12:00", "8h às 12h"],
  ["manhã", "", "", ""],
])("horário %s", (texto, horarioDe, horarioAte, mostra) => {
  expect(lerHorario(texto)).toEqual({ horarioDe, horarioAte });
  expect(textoDoHorario({ horarioDe, horarioAte })).toBe(mostra);
});

it("dias do painel: na sexta e no sábado aparece a segunda; não monta para trás nem longe demais", () => {
  expect(diasDoPainel("2026-12-25").map((d) => d.data)).toEqual(["2026-12-25", "2026-12-26", "2026-12-28"]);
  expect(diasDoPainel("2026-12-26").map((d) => d.data)).toEqual(["2026-12-26", "2026-12-27", "2026-12-28"]);
  expect(diasDoPainel("2026-12-24")).toHaveLength(2);
  expect(["2026-12-23", "2026-12-24", "2026-12-31", "2027-01-01"].map((d) => podeMontarNoDia(d, "2026-12-24"))).toEqual([false, true, true, false]);
});

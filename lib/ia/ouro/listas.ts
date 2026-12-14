/**
 * Listas de ouro: EXEMPLOS FICTÍCIOS (clientes inventados, ruas genéricas),
 * no formato das listas do dia. Medem o acerto da extração (scripts/avaliar-ia.ts).
 * Esperado só nos campos que importam para achar e fazer a parada.
 */
export interface Esperada {
  tipo: "entrega" | "coleta";
  cidade: string;
  /** Pedaço que tem de aparecer no endereço (rua + número), sem acento/caixa. */
  endereco: string;
  cliente?: string;
  horarioDe?: string;
  horarioAte?: string;
  prioridade?: boolean;
}

export interface ListaOuro {
  nome: string;
  texto: string;
  esperado: Esperada[];
}

const e = (tipo: Esperada["tipo"], cidade: string, endereco: string, extra: Partial<Esperada> = {}): Esperada => ({
  tipo,
  cidade,
  endereco,
  ...extra,
});

export const LISTAS_OURO: ListaOuro[] = [
  {
    nome: "1 · impressa por seções",
    texto: `ROTA 10/12 - MOTORISTA EXEMPLO
ENTREGAS LINS
1. Mercado Exemplo Ltda - R. XV de Novembro, 120 - Centro
2. Padaria Modelo - Av. São Paulo 1500 - Vl. Exemplo
3. Farmácia Fictícia - R. Rio Grande do Sul, 88 - Jd. Exemplo  *URGENTE*
ENTREGAS PENÁPOLIS
4. Loja Exemplo Calçados - R. Marechal Deodoro, 455 - Centro
5. Auto Peças Modelo - Av. Brasil 2010
COLETAS
6. Promissão - Distribuidora Exemplo - R. Sete de Setembro 300 - até 14h
7. Getulina - Oficina Fictícia - Av. Rio Branco, 75 - 2 volumes
8. Lins - Gráfica Modelo - R. Tiradentes, 910 - às 16h
TOTAL: 5 entregas / 3 coletas`,
    esperado: [
      e("entrega", "Lins", "xv de novembro, 120", { cliente: "Mercado Exemplo" }),
      e("entrega", "Lins", "sao paulo, 1500", { cliente: "Padaria Modelo" }),
      e("entrega", "Lins", "rio grande do sul, 88", { cliente: "Farmacia Ficticia", prioridade: true }),
      e("entrega", "Penápolis", "marechal deodoro, 455", { cliente: "Loja Exemplo" }),
      e("entrega", "Penápolis", "brasil, 2010", { cliente: "Auto Pecas Modelo" }),
      e("coleta", "Promissão", "sete de setembro, 300", { cliente: "Distribuidora Exemplo", horarioAte: "14:00" }),
      e("coleta", "Getulina", "rio branco, 75", { cliente: "Oficina Ficticia" }),
      e("coleta", "Lins", "tiradentes, 910", { cliente: "Grafica Modelo", horarioDe: "16:00" }),
    ],
  },
  {
    nome: "2 · mensagem de WhatsApp",
    texto: `bom dia! segue a de hoje
entrega mercearia exemplo rua 13 de maio 210 centro penapolis
entrega casa da racao modelo av dos expedicionarios 1200 alto alegre
coleta no deposito ficticio guaicara rua joao pessoa 40 tem q ser antes das 11
entrega lins rua osvaldo cruz 77 sra exemplo (ligar antes)
coleta promissao av. washington luis 980 loja modelo - chefe pediu prioridade
entrega cafelandia r. sao paulo 15 bazar exemplo
obrigado`,
    esperado: [
      e("entrega", "Penápolis", "13 de maio, 210", { cliente: "Mercearia Exemplo" }),
      e("entrega", "Alto Alegre", "expedicionarios, 1200", { cliente: "Casa da Racao Modelo" }),
      e("coleta", "Guaiçara", "joao pessoa, 40", { cliente: "Deposito Ficticio", horarioAte: "11:00" }),
      e("entrega", "Lins", "osvaldo cruz, 77"),
      e("coleta", "Promissão", "washington luis, 980", { cliente: "Loja Modelo", prioridade: true }),
      e("entrega", "Cafelândia", "sao paulo, 15", { cliente: "Bazar Exemplo" }),
    ],
  },
  {
    nome: "3 · lista longa misturada",
    texto: `LINHA DO DIA
LINS
E - Empório Exemplo - R. Floriano Peixoto 1001
E - Ótica Modelo - R. Dom Pedro II, 300
C - Metalúrgica Fictícia - Av. Nicolau Zarvos 2500 - entre 8 e 10h
E - Clínica Exemplo - R. Prudente de Moraes 640
E - Papelaria Modelo - R. Olavo Bilac 52
C - Marcenaria Exemplo - R. Campos Salles 1290 - até 15h
PENÁPOLIS
E - Supermercado Fictício - Av. Luiz Osório 800
E - Floricultura Exemplo - R. Barão do Rio Branco 233
C - Laticínio Modelo - Rod. SP-461 km 3 - às 9h - URGENTE
E - Pet Shop Exemplo - R. Santos Dumont 410
PROMISSÃO
E - Restaurante Modelo - R. Bahia 150
E - Livraria Fictícia - Av. Getúlio Vargas 1777
C - Cerâmica Exemplo - Estrada Municipal s/n - até 12h
GETULINA
E - Açougue Modelo - R. Rui Barbosa 66
E - Escola Exemplo - Pç. da Matriz 1
SABINO
C - Sítio Fictício - Estrada do Café km 2 - de manhã
GUAIMBÊ
E - Armazém Exemplo - R. Principal 20
AVANHANDAVA
E - Loja Modelo Móveis - Av. Brasil 505
C - Cooperativa Fictícia - R. Paraná 900 - às 13h30`,
    esperado: [
      e("entrega", "Lins", "floriano peixoto, 1001", { cliente: "Emporio Exemplo" }),
      e("entrega", "Lins", "dom pedro ii, 300", { cliente: "Otica Modelo" }),
      e("coleta", "Lins", "nicolau zarvos, 2500", { cliente: "Metalurgica Ficticia", horarioDe: "08:00", horarioAte: "10:00" }),
      e("entrega", "Lins", "prudente de moraes, 640", { cliente: "Clinica Exemplo" }),
      e("entrega", "Lins", "olavo bilac, 52", { cliente: "Papelaria Modelo" }),
      e("coleta", "Lins", "campos salles, 1290", { cliente: "Marcenaria Exemplo", horarioAte: "15:00" }),
      e("entrega", "Penápolis", "luiz osorio, 800", { cliente: "Supermercado Ficticio" }),
      e("entrega", "Penápolis", "barao do rio branco, 233", { cliente: "Floricultura Exemplo" }),
      e("coleta", "Penápolis", "sp-461", { cliente: "Laticinio Modelo", horarioDe: "09:00", prioridade: true }),
      e("entrega", "Penápolis", "santos dumont, 410", { cliente: "Pet Shop Exemplo" }),
      e("entrega", "Promissão", "bahia, 150", { cliente: "Restaurante Modelo" }),
      e("entrega", "Promissão", "getulio vargas, 1777", { cliente: "Livraria Ficticia" }),
      e("coleta", "Promissão", "estrada municipal", { cliente: "Ceramica Exemplo", horarioAte: "12:00" }),
      e("entrega", "Getulina", "rui barbosa, 66", { cliente: "Acougue Modelo" }),
      e("entrega", "Getulina", "praca da matriz, 1", { cliente: "Escola Exemplo" }),
      e("coleta", "Sabino", "estrada do cafe", { cliente: "Sitio Ficticio" }),
      e("entrega", "Guaimbê", "principal, 20", { cliente: "Armazem Exemplo" }),
      e("entrega", "Avanhandava", "brasil, 505", { cliente: "Loja Modelo Moveis" }),
      e("coleta", "Avanhandava", "parana, 900", { cliente: "Cooperativa Ficticia", horarioDe: "13:30" }),
    ],
  },
];

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import { DayProgress } from "./day-progress";
import { OfflineBanner } from "./offline-banner";
import { RouteLine, pontosPadrao } from "./route-line";
import { StopCard } from "./stop-card";
import { idDoCampo, TextField } from "./text-field";
import { textoDoProgresso, trechoConcluido, rotuloDoNo } from "./tipos";
import { TypeChip } from "./type-chip";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("regras puras", () => {
  it("monta o texto do progresso com singular e plural", () => {
    expect(textoDoProgresso(7, 20, 3)).toEqual({ contagem: "7 de 20", resto: "3 coletas faltando", pct: 35 });
    expect(textoDoProgresso(1, 2, 1, 1).resto).toBe("1 coleta faltando · 1 entrega faltando");
    expect(textoDoProgresso(0, 0).pct).toBe(0);
    expect(textoDoProgresso(30, 20).pct).toBe(100);
  });
  it("só enche o trecho quando a parada termina", () => {
    expect(trechoConcluido("feita")).toBe(true);
    expect(trechoConcluido("naodeu")).toBe(true);
    expect(trechoConcluido("atual")).toBe(false);
    expect(trechoConcluido("duvidosa")).toBe(false);
  });
  it("nó tem rótulo em palavras", () => {
    expect(rotuloDoNo(3, "naodeu")).toBe("Parada 3, não feita");
  });
  it("gera id de campo com acento", () => {
    expect(idDoCampo("Endereço da parada")).toBe("ml-f-endereço-da-parada");
  });
  it("distribui pontos padrão no quadro", () => {
    const p = pontosPadrao(5);
    expect(p).toHaveLength(5);
    expect(p[0][0]).toBe(34);
    expect(p[4][0]).toBe(366);
  });
});

describe("Button", () => {
  it("carregando mostra 'Aguarde…' e marca aria-busy", () => {
    const out = html(<Button loading>Feito</Button>);
    expect(out).toContain("Aguarde…");
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain(">Feito<");
  });
  it("desabilitado continua com rótulo", () => {
    const out = html(<Button variant="secondary" disabled>Não deu</Button>);
    expect(out).toContain("disabled");
    expect(out).toContain("Não deu");
    expect(out).toContain("ml-btn--secondary");
  });
});

describe("TypeChip", () => {
  it("sempre ícone + palavra", () => {
    expect(html(<TypeChip tipo="coleta" />)).toMatch(/<svg[\s\S]*Coleta/);
    expect(html(<TypeChip tipo="entrega" size="lg" />)).toContain("Entrega");
  });
});

describe("StopCard", () => {
  const base = { n: 4, tipo: "entrega" as const, endereco: "Rua Exemplo, 100", cidade: "Cidade Exemplo" };
  it("atual mostra 'Próxima parada' e chip grande", () => {
    const out = html(<StopCard {...base} status="atual" />);
    expect(out).toContain("Próxima parada");
    expect(out).toContain("ml-chip--lg");
  });
  it("não deu mostra palavra e motivo", () => {
    expect(html(<StopCard {...base} status="naodeu" motivo="Fechado" />)).toContain("Não feita · Fechado");
  });
  it("duvidosa pede confirmação", () => {
    expect(html(<StopCard {...base} status="duvidosa" duvida="Número" />)).toContain("Confirmar · Número");
  });
  it("feita mostra 'Feita'", () => {
    expect(html(<StopCard {...base} status="feita" />)).toContain("Feita");
  });
});

describe("DayProgress", () => {
  it("expõe progresso acessível", () => {
    const out = html(<DayProgress done={7} total={20} coletasFaltando={3} />);
    expect(out).toContain('role="progressbar"');
    expect(out).toContain('aria-valuetext="7 de 20 paradas"');
    expect(out).toContain("width:35%");
  });
});

describe("OfflineBanner", () => {
  it("tem texto padrão em português", () => {
    expect(html(<OfflineBanner />)).toContain("Sem sinal");
  });
});

describe("TextField", () => {
  it("erro liga o campo à mensagem", () => {
    const out = html(<TextField label="Endereço" error="Não achei esse endereço." />);
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="ml-f-endereço-err"');
  });
  it("mostra 'Falar' só com onVoice", () => {
    expect(html(<TextField label="Lista" onVoice={() => {}} />)).toContain("Falar");
    expect(html(<TextField label="Lista" />)).not.toContain("Falar");
  });
});

describe("RouteLine", () => {
  const stops = [
    { n: 1, status: "feita" as const },
    { n: 2, status: "atual" as const },
    { n: 3, status: "pendente" as const },
  ];
  it("lista: trecho depois de parada feita é sólido", () => {
    const out = html(<RouteLine stops={stops} />);
    expect(out.match(/ml-rail__link/g)).toHaveLength(2);
    expect(out.match(/is-done/g)).toHaveLength(1);
  });
  it("mapa desenha um trecho a menos que as paradas", () => {
    const out = html(<RouteLine variant="map" stops={stops} />);
    expect(out.match(/ml-map__seg/g)).toHaveLength(2);
    expect(out).toContain("Esquema da linha com 3 paradas");
  });
});

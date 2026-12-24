/**
 * O que a pessoa está montando no painel: muda na tela na hora e vai para o servidor em seguida,
 * uma gravação por vez. Sem sinal nada se perde: fica na tela e tenta de novo.
 */
import type { RespostaPainel } from "@/app/painel/acoes";
import type { DiaPainel, LinhaParaSalvar, MotoristaPainel, ParadaPainel } from "./regras";

type Alvo = { empresaId: string; data: string };
export interface Servidor {
  ler: (d: Alvo) => Promise<RespostaPainel>;
  salvar: (d: Alvo & { linhas: LinhaParaSalvar[] }) => Promise<RespostaPainel>;
  enviar: (d: Alvo & { linhaId: string; versao: string }) => Promise<RespostaPainel>;
  trazer: (d: Alvo & { linhaId: string }) => Promise<RespostaPainel>;
  acrescentar: (d: Alvo & { linhaId: string; paradas: ParadaPainel[] }) => Promise<RespostaPainel>;
}

export interface Aviso {
  texto: string;
  tipo: "ok" | "erro";
  desfazer?: boolean;
}
export interface Estado {
  dias: Readonly<Record<string, DiaPainel>>;
  /** Mudado na tela e ainda não gravado: "data|motorista" → paradas. */
  mudadas: Readonly<Record<string, ParadaPainel[]>>;
  gravando: boolean;
  /** A última tentativa não chegou ao servidor. */
  semSinal: boolean;
  aviso: Aviso | null;
  /** Um botão de enviar, trazer ou acrescentar está rodando. */
  ocupado: boolean;
}

const chave = (data: string, motoristaId: string) => `${data}|${motoristaId}`;
const TENTAR_DE_NOVO_MS = 5000;

const TEXTOS: Record<Extract<RespostaPainel, { ok: false }>["motivo"], string> = {
  negado: "Você não pode mais mudar esta linha. Mostrando como ela está agora.",
  mudou: "Outra pessoa mexeu nesta linha. Mostrando a versão mais nova.",
  vazia: "Adicione pelo menos uma parada antes de enviar.",
  sem_endereco: "Tem parada sem endereço. Complete antes de enviar.",
  comecou: "O motorista já começou esta linha. Não dá mais para trazer de volta.",
  fechada: "O motorista já fechou o dia. A parada não entrou.",
  cheia: "A linha passou do limite de 90 paradas.",
  sessao: "Sua sessão acabou. Entre de novo.",
  dia: "Não dá para mudar linhas deste dia.",
  falha: "Não deu para salvar agora. Veja o sinal e tente de novo.",
};

export class LojaDoPainel {
  private estado: Estado;
  private ouvintes = new Set<() => void>();
  private rodando: Promise<void> | null = null;
  private relogio: ReturnType<typeof setTimeout> | null = null;
  private volta: { data: string; antes: Record<string, ParadaPainel[]> } | null = null;

  constructor(
    private readonly empresaId: string,
    dia: DiaPainel,
    private readonly servidor: Servidor,
  ) {
    this.estado = { dias: { [dia.data]: dia }, mudadas: {}, gravando: false, semSinal: false, aviso: null, ocupado: false };
  }

  assinar = (f: () => void) => {
    this.ouvintes.add(f);
    return () => void this.ouvintes.delete(f);
  };
  ver = () => this.estado;
  private mudar(e: Partial<Estado>) {
    this.estado = { ...this.estado, ...e };
    this.ouvintes.forEach((f) => f());
  }
  avisar = (aviso: Aviso | null) => this.mudar({ aviso });
  get pendente() {
    return Object.keys(this.estado.mudadas).length > 0;
  }
  desligar() {
    if (this.relogio) clearTimeout(this.relogio);
  }

  /** O dia como a pessoa vê: o que está no servidor com as mudanças dela por cima. */
  static dia(e: Estado, data: string): MotoristaPainel[] | null {
    return (
      e.dias[data]?.motoristas.map((m) => {
        const p = e.mudadas[chave(data, m.id)];
        if (!p) return m;
        return { ...m, linha: { id: "", versao: "", status: "rascunho" as const, enviadaAs: "", fechadaAs: "", ...m.linha, paradas: p } };
      }) ?? null
    );
  }
  private paradas(data: string, motoristaId: string): ParadaPainel[] {
    return this.estado.mudadas[chave(data, motoristaId)] ?? this.estado.dias[data]?.motoristas.find((m) => m.id === motoristaId)?.linha?.paradas ?? [];
  }

  private receber(dia: DiaPainel) {
    this.mudar({ dias: { ...this.estado.dias, [dia.data]: dia } });
  }

  /** Busca o dia de novo. Calado: sem sinal, a tela segue com o que tem. Devolve false se não conseguiu abrir um dia novo. */
  async atualizar(data: string): Promise<boolean> {
    const mexendo = () => !!this.estado.dias[data] && (this.pendente || this.estado.gravando || this.estado.ocupado);
    if (mexendo()) return true;
    const r = await this.servidor.ler({ empresaId: this.empresaId, data }).catch(() => null);
    // Mexeu enquanto a resposta vinha: ela já nasceu velha.
    if (r?.ok && !mexendo()) this.receber(r.dia);
    else if (r && !r.ok && r.motivo === "sessao") this.avisar({ texto: TEXTOS.sessao, tipo: "erro" });
    return !!this.estado.dias[data];
  }

  /** Muda rascunhos na tela. `texto` vira o aviso com "Desfazer"; sem ele, a mudança é pequena demais para avisar. */
  editar(data: string, novas: Record<string, ParadaPainel[]>, texto?: string) {
    const antes = Object.fromEntries(Object.keys(novas).map((id) => [id, this.paradas(data, id)]));
    if (texto) this.volta = { data, antes };
    this.por(data, novas);
    if (texto) this.avisar({ texto, tipo: "ok", desfazer: true });
    else if (this.estado.aviso?.desfazer) this.avisar(null); // desfazer apagaria também esta mudança
  }
  private por(data: string, novas: Record<string, ParadaPainel[]>) {
    this.mudar({ mudadas: { ...this.estado.mudadas, ...Object.fromEntries(Object.entries(novas).map(([id, p]) => [chave(data, id), p])) } });
    void this.gravar();
  }
  desfazer() {
    const v = this.volta;
    this.volta = null;
    this.avisar(null);
    if (v) this.por(v.data, v.antes);
  }

  /** Grava tudo o que mudou, um pedido por vez. Resolve quando não há mais nada para gravar ou quando falhou. */
  gravar = (): Promise<void> => {
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = null;
    this.rodando ??= this.fila().finally(() => {
      this.rodando = null;
      this.mudar({ gravando: false });
      if (this.pendente) this.relogio = setTimeout(() => void this.gravar(), TENTAR_DE_NOVO_MS);
    });
    return this.rodando;
  };
  private async fila() {
    while (this.pendente) {
      this.mudar({ gravando: true });
      const enviadas = this.estado.mudadas;
      const data = Object.keys(enviadas)[0].split("|")[0];
      const deste = Object.keys(enviadas).filter((k) => k.startsWith(`${data}|`));
      const linhas = deste.map((k): LinhaParaSalvar => {
        const motoristaId = k.slice(data.length + 1);
        return { motoristaId, versao: this.estado.dias[data]?.motoristas.find((m) => m.id === motoristaId)?.linha?.versao ?? null, paradas: enviadas[k] };
      });
      const r = await this.servidor.salvar({ empresaId: this.empresaId, data, linhas }).catch((): RespostaPainel => ({ ok: false, motivo: "falha" }));
      if (!r.ok && (r.motivo === "falha" || r.motivo === "sessao")) {
        this.mudar({ semSinal: true });
        if (r.motivo === "sessao") this.avisar({ texto: TEXTOS.sessao, tipo: "erro" });
        return;
      }
      // Gravou (ou foi recusado): solta o que foi neste pedido. O que mudou de novo no meio tempo continua.
      const restam = { ...this.estado.mudadas };
      for (const k of deste) if (!r.ok || restam[k] === enviadas[k]) delete restam[k];
      this.mudar({ mudadas: restam, semSinal: false, dias: r.dia ? { ...this.estado.dias, [data]: r.dia } : this.estado.dias });
      if (!r.ok) {
        this.volta = null;
        this.avisar({ texto: TEXTOS[r.motivo], tipo: "erro" });
      }
    }
  }

  private async agir(fn: () => Promise<RespostaPainel>, certo: (dia: DiaPainel) => string): Promise<boolean> {
    if (this.estado.ocupado) return false;
    this.mudar({ ocupado: true });
    try {
      // Primeiro o que está na tela: envia exatamente o que a pessoa está vendo.
      await this.gravar();
      if (this.pendente) {
        this.avisar({ texto: TEXTOS.falha, tipo: "erro" });
        return false;
      }
      this.volta = null;
      const r = await fn().catch((): RespostaPainel => ({ ok: false, motivo: "falha" }));
      if (r.dia) this.receber(r.dia);
      this.avisar(r.ok ? { texto: certo(r.dia), tipo: "ok" } : { texto: TEXTOS[r.motivo], tipo: "erro" });
      return r.ok;
    } finally {
      this.mudar({ ocupado: false });
    }
  }
  private motorista = (data: string, id: string) => this.estado.dias[data]?.motoristas.find((m) => m.id === id);

  enviar = (data: string, motoristaId: string) =>
    this.agir(
      () => {
        const l = this.motorista(data, motoristaId)?.linha;
        return l ? this.servidor.enviar({ empresaId: this.empresaId, data, linhaId: l.id, versao: l.versao }) : Promise.resolve({ ok: false, motivo: "vazia" });
      },
      () => `Linha enviada para ${this.motorista(data, motoristaId)?.nome}.`,
    );
  trazer = (data: string, motoristaId: string) =>
    this.agir(
      () => this.servidor.trazer({ empresaId: this.empresaId, data, linhaId: this.motorista(data, motoristaId)?.linha?.id ?? "" }),
      () => `A linha voltou para você e saiu do celular de ${this.motorista(data, motoristaId)?.nome}.`,
    );
  acrescentar = (data: string, motoristaId: string, paradas: ParadaPainel[]) =>
    this.agir(
      () => this.servidor.acrescentar({ empresaId: this.empresaId, data, linhaId: this.motorista(data, motoristaId)?.linha?.id ?? "", paradas }),
      () => `${paradas.length === 1 ? "A parada entrou" : `${paradas.length} paradas entraram`} no fim da linha de ${this.motorista(data, motoristaId)?.nome}.`,
    );
}

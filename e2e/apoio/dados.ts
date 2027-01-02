// Dados SÓ de teste (exemplos, não são contas reais).
export const PROJETOS = ["chromium-360", "chromium-390", "webkit-360", "webkit-390"] as const;

/**
 * Contas por projeto: os projetos rodam em paralelo e o limite de tentativas
 * é por usuário, então dividir a mesma conta faria um teste bloquear o outro.
 */
const sufixo = (projeto: string) => projeto.replace(/[^a-z0-9]/g, "");
export const usuarioMotorista = (projeto: string) => `motorista.${sufixo(projeto)}`;
export const usuarioMapa = (projeto: string) => `mapa.${sufixo(projeto)}`;
export const usuarioRota = (projeto: string) => `rota.${sufixo(projeto)}`;
export const usuarioBloqueio = (projeto: string) => `bloqueio.${sufixo(projeto)}`;
export const usuarioFotos = (projeto: string) => `fotos.${sufixo(projeto)}`;
export const usuarioArrastar = (projeto: string) => `arrastar.${sufixo(projeto)}`;
export const usuarioLinha = (projeto: string) => `linha.${sufixo(projeto)}`;

export const usuarioSemSinal = (projeto: string) => `semsinal.${sufixo(projeto)}`;
export const usuarioConta = (projeto: string) => `conta.${sufixo(projeto)}`;

/** Administrador do app e motorista convidado (papéis e convites). */
export const usuarioAdmin = (projeto: string) => `painel.${sufixo(projeto)}`;
export const usuarioConvidado = (projeto: string) => `convidado.${sufixo(projeto)}`;
export const usuarioResponsavel = (projeto: string) => `chefe.${sufixo(projeto)}`;

/** Linha enviada: uma empresa por projeto, com despachante e dois motoristas. */
export const usuarioDespachante = (projeto: string) => `despacho.${sufixo(projeto)}`;
export const usuarioDoDia = (projeto: string) => `dodia.${sufixo(projeto)}`;
export const usuarioColega = (projeto: string) => `colega.${sufixo(projeto)}`;

/** Painel do dono: outra empresa, cheia de dados inventados. */
export const usuarioDono = (projeto: string) => `dono.${sufixo(projeto)}`;
export const usuarioGestaoDespacho = (projeto: string) => `gestao.${sufixo(projeto)}`;

/** Senha esquecida, segundo código e privacidade: cada história muda a conta, então tem gente só dela. */
export const usuarioAdminCodigo = (projeto: string) => `codigo.${sufixo(projeto)}`;
export const usuarioEquipe = (projeto: string) => `equipe.${sufixo(projeto)}`;
export const usuarioEsquecido = (projeto: string) => `esquecido.${sufixo(projeto)}`;
export const usuarioAvulso = (projeto: string) => `avulso.${sufixo(projeto)}`;
export const usuarioPrivado = (projeto: string) => `privado.${sufixo(projeto)}`;

export const E2E = {
  portaApp: 3100,
  portaBanco: 5544,
  baseURL: "http://localhost:3100",
  secret: "segredo-so-de-teste-e2e-0123456789abcdef",
  nomeMotorista: "Motorista Exemplo",
  empresa: "Expresso Exemplo",
  empresaDosAcessos: "Acessos Exemplo",
  empresaDoDono: "Transportes Exemplo",
  senha: "senha-exemplo-123",
  senhaNova: "girassol canoa tijolo 82",
} as const;

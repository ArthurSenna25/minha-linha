import { createInterface } from "node:readline";
import { Writable } from "node:stream";

export function perguntarOculto(pergunta: string): Promise<string> {
  let mudo = false;
  const saida = new Writable({
    write(chunk, _enc, cb) {
      if (!mudo) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output: saida, terminal: true });
  return new Promise((resolve) => {
    rl.question(pergunta, (resposta) => {
      rl.close();
      process.stdout.write("\n");
      resolve(resposta);
    });
    mudo = true;
  });
}

/** Senha da variável NOVA_SENHA ou digitada duas vezes, sem aparecer na tela. null = não bateram. */
export async function pedirSenhaNova(usuario: string, minimo: number): Promise<string | null> {
  if (process.env.NOVA_SENHA) return process.env.NOVA_SENHA;
  const senha = await perguntarOculto(`Senha para ${usuario} (mín. ${minimo} caracteres): `);
  return senha === (await perguntarOculto("Repita a senha: ")) ? senha : null;
}

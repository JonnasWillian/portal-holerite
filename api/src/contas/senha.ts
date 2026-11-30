import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

/**
 * Regra de tamanho da senha, num único ponto. 8 por enquanto: o P.O. ainda decide entre 15 e 8
 * (parecer do Tech Lead, S-4). O máximo existe para não cortar frases longas nem aceitar entradas
 * enormes no Argon2.
 */
export const SENHA_MINIMA = 8;
export const SENHA_MAXIMA = 128;

/** Argon2id com os parâmetros mínimos do OWASP Password Storage Cheat Sheet (19 MiB, 2 passes). */
const PARAMETROS = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 } as const;
const derivar = promisify(argon2);

function b64(buffer: Buffer): string {
  return buffer.toString('base64').replace(/=+$/, '');
}

export class SenhaForaDaRegraError extends Error {
  constructor() {
    super(`A senha precisa ter de ${SENHA_MINIMA} a ${SENHA_MAXIMA} caracteres`);
    this.name = 'SenhaForaDaRegraError';
  }
}

/** Hash no formato PHC: $argon2id$v=19$m=...,t=...,p=...$<sal>$<hash>. */
export async function gerarHashDeSenha(senha: string): Promise<string> {
  if (senha.length < SENHA_MINIMA || senha.length > SENHA_MAXIMA) throw new SenhaForaDaRegraError();
  const nonce = randomBytes(16);
  const hash = await derivar('argon2id', { message: senha, nonce, ...PARAMETROS });
  const { memory: m, passes: t, parallelism: p } = PARAMETROS;
  return `$argon2id$v=19$m=${m},t=${t},p=${p}$${b64(nonce)}$${b64(hash)}`;
}

const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

async function confere(senha: string, hashGuardado: string): Promise<boolean> {
  const partes = PHC.exec(hashGuardado);
  if (!partes) return false;
  const [, m, t, p, sal, esperado] = partes;
  const alvo = Buffer.from(esperado, 'base64');
  const calculado = await derivar('argon2id', {
    message: senha,
    nonce: Buffer.from(sal, 'base64'),
    memory: Number(m),
    passes: Number(t),
    parallelism: Number(p),
    tagLength: alvo.length,
  });
  return calculado.length === alvo.length && timingSafeEqual(calculado, alvo);
}

/** Hash de uma senha aleatória, para conferir quando a conta não existe ou não tem senha. */
const hashFicticio = gerarHashDeSenha(randomBytes(24).toString('base64'));

/**
 * Confere a senha. Sem hash (conta inexistente ou sem primeiro acesso), roda o Argon2 do mesmo jeito
 * e devolve false: o tempo de resposta não revela se a conta existe (parecer do Tech Lead, S-3).
 */
export async function conferirSenha(senha: string, hashGuardado: string | null): Promise<boolean> {
  if (senha.length > SENHA_MAXIMA) return false;
  const ok = await confere(senha, hashGuardado ?? (await hashFicticio));
  return ok && hashGuardado !== null;
}

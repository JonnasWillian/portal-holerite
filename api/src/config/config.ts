export type Ambiente = 'development' | 'test' | 'production';

export interface Config {
  ambiente: Ambiente;
  porta: number;
  /** Domínio sob o qual ficam os subdomínios das empresas (ADR-008). */
  dominioBase: string;
  databaseUrlApp: string;
}

export const CONFIG = Symbol('CONFIG');

const AMBIENTES: readonly Ambiente[] = ['development', 'test', 'production'];

function obrigatoria(env: NodeJS.ProcessEnv, nome: string): string {
  const valor = env[nome]?.trim();
  if (!valor) throw new Error(`Variável de ambiente obrigatória ausente: ${nome}`);
  return valor;
}

function ehLocal(dominio: string): boolean {
  return dominio === 'localhost' || dominio.endsWith('.localhost') || /^[\d.]+$/.test(dominio);
}

/**
 * Lê e valida a configuração. A única folga de desenvolvimento é aceitar "localhost" como domínio
 * base (com certificado autoassinado no servidor da web); em produção ela é recusada.
 */
export function carregarConfig(env: NodeJS.ProcessEnv): Config {
  const ambiente = obrigatoria(env, 'NODE_ENV') as Ambiente;
  if (!AMBIENTES.includes(ambiente)) {
    throw new Error(`NODE_ENV inválido: use ${AMBIENTES.join(', ')}`);
  }

  const dominioBase = obrigatoria(env, 'DOMINIO_BASE').toLowerCase();
  if (ambiente === 'production' && ehLocal(dominioBase)) {
    throw new Error('DOMINIO_BASE local não é permitido em produção');
  }

  const porta = Number(env.PORTA ?? '3000');
  if (!Number.isInteger(porta) || porta <= 0 || porta > 65535) {
    throw new Error('PORTA inválida');
  }

  return { ambiente, porta, dominioBase, databaseUrlApp: obrigatoria(env, 'DATABASE_URL_APP') };
}

/**
 * Cookie de sessão (usado a partir da T3). É igual em todos os ambientes: o desenvolvimento local
 * também roda em HTTPS, então não existe versão relaxada do cookie.
 */
export const COOKIE_DE_SESSAO = {
  nome: '__Host-sessao',
  opcoes: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
} as const;

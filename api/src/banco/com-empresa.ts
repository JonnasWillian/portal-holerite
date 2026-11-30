import { type Kysely, sql, type Transaction } from 'kysely';
import { EMPRESA_DA_TRANSACAO } from './isolamento.js';
import type { Tabelas } from './tabelas.js';

/**
 * Transação já presa a uma empresa: é o que repositórios e manipuladores recebem, nunca o pool.
 * Não enxerga as tabelas da plataforma fora do RLS (lista fechada): `tarefa`, que só o módulo
 * banco lê e grava (executor e `enfileirarTarefa`), e `auditoria_administrador`, que é só do
 * papel admin_plataforma.
 */
export type Trx = Transaction<Omit<Tabelas, 'tarefa' | 'auditoria_administrador'>>;

/** Entrega a transação completa do módulo banco com o tipo restrito. Só muda o tipo. */
export function restringir(trx: Transaction<Tabelas>): Trx {
  return trx as unknown as Trx;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class EmpresaInvalidaError extends Error {
  constructor() {
    super('Identificador de empresa inválido');
    this.name = 'EmpresaInvalidaError';
  }
}

export function validarEmpresaId(empresaId: string): void {
  if (typeof empresaId !== 'string' || !UUID.test(empresaId)) throw new EmpresaInvalidaError();
}

/**
 * Define a empresa só para a transação atual: set_config(..., true) equivale a SET LOCAL, mas
 * aceita parâmetro. Nunca por sessão, porque a configuração de sessão vazaria pelo pool.
 */
export async function definirEmpresaNaTransacao(trx: Transaction<Tabelas>, empresaId: string): Promise<void> {
  validarEmpresaId(empresaId);
  await sql`select set_config('app.empresa_id', ${empresaId}, true)`.execute(trx);
}

/**
 * Único caminho para ler ou gravar dados de empresa: abre uma transação, define a empresa e roda
 * o callback. Confirma se o callback termina; desfaz se ele lança.
 */
export async function comEmpresa<T>(
  db: Kysely<Tabelas>,
  empresaId: string,
  callback: (trx: Trx) => Promise<T>,
): Promise<T> {
  validarEmpresaId(empresaId);
  return db.transaction().execute(async (trx) => {
    await definirEmpresaNaTransacao(trx, empresaId);
    return callback(restringir(trx));
  });
}

/**
 * Enfileira uma tarefa para a empresa da transação. A empresa não é parâmetro: vem da própria
 * transação, então não dá para enfileirar para outra. Fora de comEmpresa, falha (NOT NULL).
 */
export async function enfileirarTarefa(trx: Trx, tipo: string, referenciaId: string | null = null): Promise<string> {
  const { rows } = await sql<{ id: string }>`
    insert into tarefa (empresa_id, tipo, referencia_id)
    values (${sql.raw(EMPRESA_DA_TRANSACAO)}, ${tipo}, ${referenciaId})
    returning id`.execute(trx);
  return rows[0].id;
}

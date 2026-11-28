import type { Kysely } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { comEmpresa, EmpresaInvalidaError, type Trx, validarEmpresaId } from './com-empresa.js';
import type { Tabelas } from './tabelas.js';

describe('comEmpresa', () => {
  it('aceita um uuid', () => {
    expect(() => validarEmpresaId('3f2b8a8e-6d1c-4c3e-9a1b-2f6e5d4c3b2a')).not.toThrow();
  });

  it.each(['', 'abc', "' or 1=1 --", '3f2b8a8e-6d1c-4c3e-9a1b-2f6e5d4c3b2a; drop table empresa', ' 3f2b8a8e-6d1c-4c3e-9a1b-2f6e5d4c3b2a'])(
    'recusa empresa inválida antes de tocar no banco: %j',
    async (empresaId) => {
      const transaction = vi.fn();
      const db = { transaction } as unknown as Kysely<Tabelas>;
      await expect(comEmpresa(db, empresaId, async () => 1)).rejects.toBeInstanceOf(EmpresaInvalidaError);
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('o Trx entregue a repositórios e manipuladores não enxerga a tabela tarefa (conferido pelo tsc)', () => {
    // Se o Trx voltar a incluir tarefa, a diretiva abaixo fica sem uso e "npm run typecheck" falha.
    const consultaProibida = (trx: Trx) =>
      // @ts-expect-error tarefa fica fora do Trx: só o módulo banco lê e grava tarefas.
      trx.selectFrom('tarefa').selectAll();
    const consultaPermitida = (trx: Trx) => trx.selectFrom('empresa').select(['id', 'subdominio']);
    expect([typeof consultaProibida, typeof consultaPermitida]).toEqual(['function', 'function']);
  });
});

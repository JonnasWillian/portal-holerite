// T19, critério 6: uma tarefa em segundo plano de X só enxerga X.
import { Logger } from '@nestjs/common';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { comEmpresa, enfileirarTarefa } from './com-empresa.js';
import { criarKysely } from './conexao.js';
import {
  criarCenario,
  desfazerCenario,
  type Empresas,
  ITENS,
  type Item,
  lerItens,
  TABELA_DE_TESTE,
  URL_APP,
  URL_DONO,
} from './isolamento.apoio.js';
import { executarProximaTarefa, type Manipulador } from './tarefas.js';

const dono = criarKysely(URL_DONO, 1);
const app = criarKysely(URL_APP, 2);
let empresas: Empresas;

async function tarefasDoCenario() {
  return dono
    .selectFrom('tarefa')
    .select(['id', 'empresa_id', 'situacao', 'tentativas', sql<boolean>`disponivel_em > now()`.as('adiada')])
    .where('empresa_id', 'in', [empresas.x, empresas.y])
    .orderBy('criada_em')
    .execute();
}

describe('tarefas em segundo plano (PostgreSQL real, papel app)', () => {
  beforeAll(async () => {
    Logger.overrideLogger(false);
    empresas = await criarCenario(dono, app);
  });

  afterEach(async () => {
    await dono.deleteFrom('tarefa').where('empresa_id', 'in', [empresas.x, empresas.y]).execute();
    await dono.updateTable('empresa').set({ situacao: 'ativa' }).where('id', 'in', [empresas.x, empresas.y]).execute();
  });

  afterAll(async () => {
    await desfazerCenario(dono, empresas);
    await Promise.all([dono.destroy(), app.destroy()]);
    Logger.overrideLogger(['log', 'error', 'warn']);
  });

  it('(6) a tarefa de X roda dentro de X e só enxerga X; a de Y, só Y', async () => {
    const idX = await comEmpresa(app, empresas.x, (trx) => enfileirarTarefa(trx, 'ler_itens'));
    const idY = await comEmpresa(app, empresas.y, (trx) => enfileirarTarefa(trx, 'ler_itens'));
    const vistos = new Map<string, { empresaDaTransacao: string; itens: Item[] }>();
    const lerItensManipulador: Manipulador = async (trx, tarefa) => {
      const { rows } = await sql<{ valor: string }>`select current_setting('app.empresa_id') as valor`.execute(trx);
      vistos.set(tarefa.id, { empresaDaTransacao: rows[0].valor, itens: await lerItens(trx) });
    };

    const primeira = await executarProximaTarefa(app, { ler_itens: lerItensManipulador });
    const segunda = await executarProximaTarefa(app, { ler_itens: lerItensManipulador });
    const nenhuma = await executarProximaTarefa(app, { ler_itens: lerItensManipulador });

    expect([primeira, segunda]).toEqual([
      { id: idX, situacao: 'concluida' },
      { id: idY, situacao: 'concluida' },
    ]);
    expect(nenhuma).toBeNull();
    expect(vistos.get(idX)!.empresaDaTransacao).toBe(empresas.x);
    expect(vistos.get(idX)!.itens.every((i) => i.empresa_id === empresas.x)).toBe(true);
    expect(vistos.get(idX)!.itens.map((i) => i.texto).sort()).toEqual([...ITENS.x].sort());
    expect(vistos.get(idY)!.empresaDaTransacao).toBe(empresas.y);
    expect(vistos.get(idY)!.itens.map((i) => i.texto).sort()).toEqual([...ITENS.y].sort());
    expect((await tarefasDoCenario()).map((t) => t.situacao)).toEqual(['concluida', 'concluida']);
  });

  it('a tarefa grava a empresa da transação; fora de comEmpresa, enfileirar falha', async () => {
    const id = await comEmpresa(app, empresas.y, (trx) => enfileirarTarefa(trx, 'ler_itens'));
    expect((await tarefasDoCenario()).find((t) => t.id === id)?.empresa_id).toBe(empresas.y);

    await expect(app.transaction().execute((trx) => enfileirarTarefa(trx, 'ler_itens'))).rejects.toMatchObject({
      code: '23502',
    });
  });

  it('a tarefa de X não grava em Y: a escrita cruzada falha e a tarefa é reagendada', async () => {
    await comEmpresa(app, empresas.x, (trx) => enfileirarTarefa(trx, 'invadir'));
    const invadir: Manipulador = async (trx) => {
      await sql`insert into ${sql.table(TABELA_DE_TESTE)} (empresa_id, texto) values (${empresas.y}, 'invasao')`.execute(
        trx,
      );
    };

    const resultado = await executarProximaTarefa(app, { invadir }, { esperaBaseSegundos: 60 });

    expect(resultado).toMatchObject({ situacao: 'reagendada', tentativas: 1 });
    expect(await tarefasDoCenario()).toMatchObject([{ situacao: 'pendente', tentativas: 1, adiada: true }]);
    expect((await comEmpresa(app, empresas.y, lerItens)).map((i) => i.texto).sort()).toEqual([...ITENS.y].sort());
  });

  it('falha do manipulador desfaz só o trabalho dele; no limite de tentativas, a tarefa falha', async () => {
    await comEmpresa(app, empresas.x, (trx) => enfileirarTarefa(trx, 'gravar_e_falhar'));
    const gravarEFalhar: Manipulador = async (trx) => {
      await sql`insert into ${sql.table(TABELA_DE_TESTE)} (empresa_id, texto)
        values (nullif(current_setting('app.empresa_id', true), '')::uuid, 'desfeito')`.execute(trx);
      throw new Error('falha simulada');
    };

    const resultado = await executarProximaTarefa(app, { gravar_e_falhar: gravarEFalhar }, { maxTentativas: 1 });

    expect(resultado).toMatchObject({ situacao: 'falhou', tentativas: 1 });
    expect(await tarefasDoCenario()).toMatchObject([{ situacao: 'falhou', tentativas: 1 }]);
    expect((await comEmpresa(app, empresas.x, lerItens)).map((i) => i.texto)).not.toContain('desfeito');
  });

  it('tarefa de empresa suspensa fica parada', async () => {
    await comEmpresa(app, empresas.y, (trx) => enfileirarTarefa(trx, 'ler_itens'));
    await dono.updateTable('empresa').set({ situacao: 'suspensa' }).where('id', '=', empresas.y).execute();

    expect(await executarProximaTarefa(app, { ler_itens: async () => {} })).toBeNull();
    expect(await tarefasDoCenario()).toMatchObject([{ situacao: 'pendente', tentativas: 0 }]);
  });

  it('dois executores ao mesmo tempo não pegam a mesma tarefa', async () => {
    await comEmpresa(app, empresas.x, (trx) => enfileirarTarefa(trx, 'demorar'));
    await comEmpresa(app, empresas.y, (trx) => enfileirarTarefa(trx, 'demorar'));
    const demorar: Manipulador = async (trx) => {
      await sql`select pg_sleep(0.2)`.execute(trx);
    };

    const [a, b] = await Promise.all([
      executarProximaTarefa(app, { demorar }),
      executarProximaTarefa(app, { demorar }),
    ]);

    expect(a?.situacao).toBe('concluida');
    expect(b?.situacao).toBe('concluida');
    expect(a?.id).not.toBe(b?.id);
  });
});

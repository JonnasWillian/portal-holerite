// T19, critérios 1, 2 e 3: o RLS na prática, com o pool reaproveitando conexões.
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comEmpresa } from './com-empresa.js';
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

const t = sql.table(TABELA_DE_TESTE);
const dono = criarKysely(URL_DONO, 1);
const app = criarKysely(URL_APP, 2);
let empresas: Empresas;

function textos(itens: Item[]): string[] {
  return itens.map((i) => i.texto).sort();
}

async function pid(db: Parameters<typeof lerItens>[0]): Promise<number> {
  const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(db);
  return rows[0].pid;
}

describe('RLS na prática (PostgreSQL real, papel app)', () => {
  beforeAll(async () => {
    expect(URL_APP, 'DATABASE_URL_APP').toBeTruthy();
    expect(new URL(URL_APP).username, 'a aplicação precisa conectar como app').toBe('app');
    empresas = await criarCenario(dono, app);
  });

  afterAll(async () => {
    await desfazerCenario(dono, empresas);
    await Promise.all([dono.destroy(), app.destroy()]);
  });

  it('(1) pool de tamanho 1: X, depois Y, depois sem empresa, na mesma conexão; a última vê zero linhas sem erro', async () => {
    const pool1 = criarKysely(URL_APP, 1);
    try {
      const deX = await comEmpresa(pool1, empresas.x, async (trx) => ({ pid: await pid(trx), itens: await lerItens(trx) }));
      const deY = await comEmpresa(pool1, empresas.y, async (trx) => ({ pid: await pid(trx), itens: await lerItens(trx) }));
      // "Sem empresa": uma transação que não passou por comEmpresa, na conexão que acabou de servir Y.
      const semEmpresa = await pool1.transaction().execute(async (trx) => {
        const { rows } = await sql<{ valor: string | null }>`
          select current_setting('app.empresa_id', true) as valor`.execute(trx);
        return { pid: await pid(trx), valor: rows[0].valor, itens: await lerItens(trx) };
      });
      const foraDeTransacao = await lerItens(pool1);

      expect(new Set([deX.pid, deY.pid, semEmpresa.pid]).size, 'a mesma conexão foi reaproveitada').toBe(1);
      expect(textos(deX.itens)).toEqual([...ITENS.x].sort());
      expect(deX.itens.every((i) => i.empresa_id === empresas.x)).toBe(true);
      expect(textos(deY.itens)).toEqual([...ITENS.y].sort());
      expect(deY.itens.every((i) => i.empresa_id === empresas.y)).toBe(true);
      // A armadilha: depois do set_config local, a variável volta como texto vazio. O nullif evita
      // o erro de conversão de ''::uuid e a consulta falha fechada.
      expect(['', null]).toContain(semEmpresa.valor);
      expect(semEmpresa.itens).toEqual([]);
      expect(foraDeTransacao).toEqual([]);
    } finally {
      await pool1.destroy();
    }
  });

  it('(2) 50 requisições intercaladas de X e Y com pool de tamanho 2: nenhuma traz dado da outra', async () => {
    const pool2 = criarKysely(URL_APP, 2);
    try {
      const pedidos = Array.from({ length: 50 }, (_, i) => (i % 2 === 0 ? empresas.x : empresas.y));
      const respostas = await Promise.all(
        pedidos.map((empresa) =>
          comEmpresa(pool2, empresa, async (trx) => {
            // Espera curta e aleatória entre definir a empresa e ler, para intercalar de verdade.
            await sql`select pg_sleep(random() * 0.02)`.execute(trx);
            return { empresa, pid: await pid(trx), itens: await lerItens(trx) };
          }),
        ),
      );

      expect(respostas).toHaveLength(50);
      expect(new Set(respostas.map((r) => r.pid)).size, 'as duas conexões do pool foram usadas').toBe(2);
      for (const r of respostas) {
        const esperado = r.empresa === empresas.x ? ITENS.x : ITENS.y;
        expect(r.itens.every((i) => i.empresa_id === r.empresa)).toBe(true);
        expect(textos(r.itens)).toEqual([...esperado].sort());
      }
    } finally {
      await pool2.destroy();
    }
  });

  describe('(3) escrita cruzada sob X', () => {
    it('inserir com empresa_id de Y falha', async () => {
      await expect(
        comEmpresa(app, empresas.x, (trx) =>
          sql`insert into ${t} (empresa_id, texto) values (${empresas.y}, 'invasao')`.execute(trx),
        ),
      ).rejects.toMatchObject({ code: '42501', message: expect.stringContaining('row-level security') });
    });

    it('atualizar ou apagar linha de Y afeta zero linhas, e Y continua igual', async () => {
      const resultado = await comEmpresa(app, empresas.x, async (trx) => {
        const atualizadas = await sql`update ${t} set texto = 'alterado' where empresa_id = ${empresas.y}`.execute(trx);
        const apagadas = await sql`delete from ${t} where empresa_id = ${empresas.y}`.execute(trx);
        return { atualizadas: atualizadas.numAffectedRows, apagadas: apagadas.numAffectedRows };
      });
      expect(resultado).toEqual({ atualizadas: 0n, apagadas: 0n });

      const deY = await comEmpresa(app, empresas.y, lerItens);
      expect(textos(deY)).toEqual([...ITENS.y].sort());
    });

    it('mover uma linha de X para Y falha (WITH CHECK)', async () => {
      await expect(
        comEmpresa(app, empresas.x, (trx) =>
          sql`update ${t} set empresa_id = ${empresas.y} where texto = 'x-1'`.execute(trx),
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });

    it('se o callback lança, comEmpresa desfaz tudo o que ele gravou', async () => {
      await expect(
        comEmpresa(app, empresas.x, async (trx) => {
          await sql`insert into ${t} (empresa_id, texto) values (${empresas.x}, 'desfeito')`.execute(trx);
          throw new Error('falha no meio');
        }),
      ).rejects.toThrow('falha no meio');
      const deX = await comEmpresa(app, empresas.x, lerItens);
      expect(textos(deX)).toEqual([...ITENS.x].sort());
    });
  });
});

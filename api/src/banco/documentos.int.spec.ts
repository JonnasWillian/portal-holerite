// T4, "X tenta Y" em documento e documento_arquivo, direto no banco como papel app (CA14).
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';
import { type ApoioDeContas, criarApoioDeContas, type EmpresaDeTeste } from './contas.apoio.js';

const app = criarKysely(process.env.DATABASE_URL_APP as string, 2);
let apoio: ApoioDeContas;
let x: EmpresaDeTeste;
let y: EmpresaDeTeste;
let documentoY: string;

describe('documentos: X tenta Y no banco (papel app)', () => {
  beforeAll(async () => {
    apoio = criarApoioDeContas();
    x = await apoio.empresa('t4b-x');
    y = await apoio.empresa('t4b-y');
    const a = await apoio.funcionario(x.id, { nome: 'Ana Teste', cpf: '11144477735', matricula: '1001', senha: null });
    const c = await apoio.funcionario(y.id, { nome: 'Davi Teste', cpf: '11144477735', matricula: '1001', senha: null });
    await apoio.documento(x.id, a, { competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: Buffer.from('%PDF-x') });
    documentoY = await apoio.documento(y.id, c, { competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: Buffer.from('%PDF-y') });
  });

  afterAll(async () => {
    await apoio.fechar();
    await app.destroy();
  });

  it('sob X, nem o metadado nem o PDF de Y aparecem, nem pelo id', async () => {
    const vistos = await comEmpresa(app, x.id, async (trx) => ({
      documentos: await trx.selectFrom('documento').select('empresa_id').execute(),
      arquivos: await trx.selectFrom('documento_arquivo').select('empresa_id').execute(),
      porId: await trx.selectFrom('documento_arquivo').select('conteudo').where('documento_id', '=', documentoY).execute(),
    }));
    expect(vistos.documentos).toEqual([{ empresa_id: x.id }]);
    expect(vistos.arquivos).toEqual([{ empresa_id: x.id }]);
    expect(vistos.porId).toEqual([]);
  });

  it('sem empresa definida, as duas tabelas devolvem zero linhas', async () => {
    const contagem = await app.transaction().execute(async (trx) => {
      const { rows } = await sql<{ d: number; a: number }>`
        select (select count(*) from documento)::int as d, (select count(*) from documento_arquivo)::int as a`.execute(trx);
      return rows[0];
    });
    expect(contagem).toEqual({ d: 0, a: 0 });
  });

  it('o app só lê: não grava, não altera e não apaga documento nem PDF', async () => {
    for (const comando of [
      sql`insert into documento_arquivo (empresa_id, documento_id, conteudo) values (${x.id}, ${documentoY}, '\\x00')`,
      sql`update documento set publicado_em = null`,
      sql`update documento_arquivo set conteudo = '\\x00'`,
      sql`delete from documento_arquivo`,
      sql`delete from documento`,
    ]) {
      await expect(comEmpresa(app, x.id, (trx) => comando.execute(trx))).rejects.toMatchObject({ code: '42501' });
    }
  });
});

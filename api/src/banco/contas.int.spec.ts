// T3, "X tenta Y" nas tabelas novas, direto no banco como papel app (CA14).
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';
import { type ApoioDeContas, criarApoioDeContas, type EmpresaDeTeste } from './contas.apoio.js';

const app = criarKysely(process.env.DATABASE_URL_APP as string, 2);
let apoio: ApoioDeContas;
let x: EmpresaDeTeste;
let y: EmpresaDeTeste;
let funcionarioY: string;
let rhY: string;

describe('contas e sessões: X tenta Y no banco (papel app)', () => {
  beforeAll(async () => {
    apoio = criarApoioDeContas();
    x = await apoio.empresa('t3b-x');
    y = await apoio.empresa('t3b-y');
    await apoio.funcionario(x.id, { nome: 'Ana Teste', cpf: '11144477735', matricula: '1001', senha: 'frase-de-teste-x' });
    funcionarioY = await apoio.funcionario(y.id, { nome: 'Bruno Teste', cpf: '11144477735', matricula: '1001', senha: 'frase-de-teste-y' });
    rhY = await apoio.rh(y.id, { nome: 'Rita Teste', email: 'rh@y.exemplo.test', senha: 'frase-de-teste-y' });
    await comEmpresa(app, y.id, (trx) =>
      trx
        .insertInto('sessao')
        .values({ empresa_id: y.id, token_hash: 'a'.repeat(64), tipo: 'funcionario', funcionario_id: funcionarioY, usuario_rh_id: null, expira_em: sql<Date>`now() + interval '1 hour'` })
        .execute(),
    );
  });

  afterAll(async () => {
    await apoio.fechar();
    await app.destroy();
  });

  it('sob X, nenhuma linha de Y aparece em funcionario, usuario_rh nem sessao', async () => {
    const vistos = await comEmpresa(app, x.id, async (trx) => ({
      funcionario: await trx.selectFrom('funcionario').select(['empresa_id', 'cpf']).execute(),
      usuario_rh: await trx.selectFrom('usuario_rh').select('empresa_id').execute(),
      sessao: await trx.selectFrom('sessao').select('empresa_id').execute(),
      porId: await trx.selectFrom('funcionario').select('id').where('id', '=', funcionarioY).execute(),
    }));
    expect(vistos.funcionario).toEqual([{ empresa_id: x.id, cpf: '11144477735' }]);
    expect(vistos.usuario_rh).toEqual([]);
    expect(vistos.sessao).toEqual([]);
    expect(vistos.porId).toEqual([]);
  });

  it('sem empresa definida, as três tabelas devolvem zero linhas', async () => {
    const contagens = await app.transaction().execute(async (trx) => {
      const { rows } = await sql<{ f: number; r: number; s: number }>`
        select (select count(*) from funcionario)::int as f, (select count(*) from usuario_rh)::int as r,
               (select count(*) from sessao)::int as s`.execute(trx);
      return rows[0];
    });
    expect(contagens).toEqual({ f: 0, r: 0, s: 0 });
  });

  it('sob X, criar sessão para a conta de Y falha, e apagar sessão de Y afeta zero linhas', async () => {
    await expect(
      comEmpresa(app, x.id, (trx) =>
        trx
          .insertInto('sessao')
          .values({ empresa_id: y.id, token_hash: 'b'.repeat(64), tipo: 'rh', funcionario_id: null, usuario_rh_id: rhY, expira_em: sql<Date>`now() + interval '1 hour'` })
          .execute(),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    const apagadas = await comEmpresa(app, x.id, (trx) => trx.deleteFrom('sessao').where('empresa_id', '=', y.id).executeTakeFirst());
    expect(apagadas.numDeletedRows).toBe(0n);
    expect(await apoio.contarSessoes(y.id)).toBe(1);
  });

  it('e-mail do funcionário: único dentro da empresa, livre entre empresas, sempre em minúsculas', async () => {
    await apoio.funcionario(x.id, { nome: 'Eva Teste', cpf: '55566677788', matricula: '2001', senha: null, email: 'eva@exemplo.test' });
    // O mesmo e-mail em outra empresa é outra conta (CA15).
    await apoio.funcionario(y.id, { nome: 'Eva Y Teste', cpf: '55566677788', matricula: '2001', senha: null, email: 'eva@exemplo.test' });
    await expect(
      apoio.funcionario(x.id, { nome: 'Outra Teste', cpf: '66677788899', matricula: '2002', senha: null, email: 'eva@exemplo.test' }),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      apoio.funcionario(x.id, { nome: 'Maiúscula Teste', cpf: '77788899900', matricula: '2003', senha: null, email: 'Eva@Exemplo.test' }),
    ).rejects.toMatchObject({ code: '23514' });
    // A matrícula não aceita @: com @, o identificador é sempre e-mail.
    await expect(
      apoio.funcionario(x.id, { nome: 'Arroba Teste', cpf: '88899900011', matricula: 'a@b', senha: null }),
    ).rejects.toMatchObject({ code: '23514' });
    // Sob X, o e-mail de Y não aparece.
    const deX = await comEmpresa(app, x.id, (trx) => trx.selectFrom('funcionario').select('empresa_id').where('email', '=', 'eva@exemplo.test').execute());
    expect(deX).toEqual([{ empresa_id: x.id }]);
  });

  it('o app não altera contas: sem UPDATE nem DELETE em funcionario e usuario_rh', async () => {
    for (const comando of [
      sql`update funcionario set situacao = 'desativado'`,
      sql`delete from funcionario`,
      sql`update usuario_rh set situacao = 'desativado'`,
      sql`delete from usuario_rh`,
    ]) {
      await expect(comEmpresa(app, y.id, (trx) => comando.execute(trx))).rejects.toMatchObject({ code: '42501' });
    }
  });
});

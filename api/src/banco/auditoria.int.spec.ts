// T5: auditoria só de inclusão (CA10), isolamento entre empresas e papel do administrador.
// Exige o banco preparado (npm run banco:preparar). O RH usa o papel app, como toda requisição.
import { randomUUID } from 'node:crypto';
import { sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registrarAcaoDoAdministrador, registrarAcesso } from './auditoria.js';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';
import { URL_APP, URL_DONO } from './isolamento.apoio.js';
import type { Tabelas } from './tabelas.js';

const URL_SUPERUSUARIO = process.env.DATABASE_URL_SUPERUSUARIO as string;
const dono = criarKysely(URL_DONO, 1);
const app = criarKysely(URL_APP, 2);
// Só para assumir o papel admin_plataforma (SET ROLE), que não tem senha no banco local.
const superusuario = criarKysely(URL_SUPERUSUARIO, 1);

const OPERADOR = `t5-teste-${randomUUID().slice(0, 8)}`;
const RH = randomUUID();
const PERMISSAO_NEGADA = { code: '42501' };

interface Cenario {
  x: string;
  y: string;
  /** Registro de uma ação do administrador dentro de X. */
  adminEmX: string;
  rhEmX: string;
  rhEmY: string;
}
let c: Cenario;

async function comoAdministrador<T>(fn: (trx: Transaction<Tabelas>) => Promise<T>): Promise<T> {
  return superusuario.transaction().execute(async (trx) => {
    await sql`set local role admin_plataforma`.execute(trx);
    return fn(trx);
  });
}

async function contarComoDono(empresa: string): Promise<number> {
  // Com FORCE, até o dono passa pelo RLS: conta dentro da empresa.
  return comEmpresa(dono, empresa, async (trx) => {
    const { n } = await trx
      .selectFrom('registro_acesso')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .executeTakeFirstOrThrow();
    return Number(n);
  });
}

describe('auditoria (PostgreSQL real)', () => {
  beforeAll(async () => {
    const sufixo = randomUUID().slice(0, 8);
    const empresas = await dono
      .insertInto('empresa')
      .values([
        { subdominio: `t5-x-${sufixo}`, nome: 'Empresa X (teste)' },
        { subdominio: `t5-y-${sufixo}`, nome: 'Empresa Y (teste)' },
      ])
      .returning(['id', 'subdominio'])
      .execute();
    const x = empresas.find((e) => e.subdominio.startsWith('t5-x-'))!.id;
    const y = empresas.find((e) => e.subdominio.startsWith('t5-y-'))!.id;

    // Gravados pelo caminho da aplicação: papel app, dentro de comEmpresa.
    const [rhEmX, adminEmX] = await comEmpresa(app, x, async (trx) => [
      await registrarAcesso(trx, { evento: 'sessao.entrada', resultado: 'sucesso', ator: { tipo: 'rh', id: RH }, ip: '203.0.113.7' }),
      await registrarAcesso(trx, { evento: 'empresa.convite_rh', resultado: 'sucesso', ator: { tipo: 'administrador' } }),
    ]);
    const rhEmY = await comEmpresa(app, y, (trx) =>
      registrarAcesso(trx, { evento: 'sessao.entrada', resultado: 'falha', ator: { tipo: 'anonimo' } }),
    );
    c = { x, y, adminEmX, rhEmX, rhEmY };
  });

  afterAll(async () => {
    if (c) {
      for (const empresa of [c.x, c.y]) {
        await comEmpresa(dono, empresa, (trx) => trx.deleteFrom('registro_acesso').execute());
      }
      await dono.deleteFrom('empresa').where('id', 'in', [c.x, c.y]).execute();
    }
    await dono.deleteFrom('auditoria_administrador').where('operador', '=', OPERADOR).execute();
    await Promise.all([dono.destroy(), app.destroy(), superusuario.destroy()]);
  });

  it('registrarAcesso grava na empresa da transação, com a data do banco', async () => {
    const linha = await comEmpresa(app, c.x, (trx) =>
      trx.selectFrom('registro_acesso').selectAll().where('id', '=', c.rhEmX).executeTakeFirstOrThrow(),
    );
    expect(linha).toMatchObject({
      empresa_id: c.x,
      evento: 'sessao.entrada',
      resultado: 'sucesso',
      ator_tipo: 'rh',
      ator_id: RH,
      alvo_tipo: null,
      alvo_id: null,
      ip: '203.0.113.7',
    });
    expect(Math.abs(linha.ocorrido_em.getTime() - Date.now())).toBeLessThan(60_000);
  });

  describe('X tenta Y', () => {
    it('sob X, só aparecem registros de X, nem buscando pelo id de um registro de Y', async () => {
      const { todos, deY } = await comEmpresa(app, c.x, async (trx) => ({
        todos: await trx.selectFrom('registro_acesso').select(['id', 'empresa_id']).execute(),
        deY: await trx.selectFrom('registro_acesso').select('id').where('id', '=', c.rhEmY).execute(),
      }));
      expect(todos.map((r) => r.id).sort()).toEqual([c.adminEmX, c.rhEmX].sort());
      expect(todos.every((r) => r.empresa_id === c.x)).toBe(true);
      expect(deY).toEqual([]);
    });

    it('sem empresa na transação, a tabela devolve zero linhas', async () => {
      const linhas = await app.selectFrom('registro_acesso').select('id').execute();
      expect(linhas).toEqual([]);
    });

    it('sob X, gravar um registro com a empresa de Y falha pelo RLS', async () => {
      await expect(
        comEmpresa(app, c.x, (trx) =>
          sql`insert into registro_acesso (empresa_id, evento, resultado, ator_tipo)
            values (${c.y}, 'sessao.entrada', 'sucesso', 'anonimo')`.execute(trx),
        ),
      ).rejects.toMatchObject({ ...PERMISSAO_NEGADA, message: expect.stringContaining('row-level security') });
      expect(await contarComoDono(c.y)).toBe(1);
    });
  });

  describe('CA10: o RH (papel app) não altera nem apaga nada, nem registro do administrador', () => {
    it.each([
      ['alterar o registro do administrador', (id: string) => sql`update registro_acesso set resultado = 'falha' where id = ${id}`],
      ['apagar o registro do administrador', (id: string) => sql`delete from registro_acesso where id = ${id}`],
      ['apagar tudo', () => sql`delete from registro_acesso`],
      ['esvaziar a tabela', () => sql`truncate registro_acesso`],
      [
        'gravar com data inventada',
        () => sql`insert into registro_acesso (empresa_id, evento, resultado, ator_tipo, ocorrido_em)
          values (nullif(current_setting('app.empresa_id', true), '')::uuid, 'sessao.entrada', 'sucesso', 'anonimo', '2000-01-01')`,
      ],
    ])('%s: permissão negada', async (_caso, comando) => {
      await expect(comEmpresa(app, c.x, (trx) => comando(c.adminEmX).execute(trx))).rejects.toMatchObject(PERMISSAO_NEGADA);
    });

    it('depois das tentativas, os registros de X continuam iguais', async () => {
      expect(await contarComoDono(c.x)).toBe(2);
      const admin = await comEmpresa(app, c.x, (trx) =>
        trx.selectFrom('registro_acesso').select(['resultado', 'ator_tipo']).where('id', '=', c.adminEmX).executeTakeFirst(),
      );
      expect(admin).toEqual({ resultado: 'sucesso', ator_tipo: 'administrador' });
    });

    it.each([
      ['ler', sql`select * from auditoria_administrador`],
      ['incluir', sql`insert into auditoria_administrador (operador, acao, resultado, simulacao) values ('rh', 'empresa.criar', 'sucesso', false)`],
      ['alterar', sql`update auditoria_administrador set resultado = 'falha'`],
      ['apagar', sql`delete from auditoria_administrador`],
    ])('a auditoria do administrador é invisível para o app: %s dá permissão negada', async (_caso, comando) => {
      await expect(comEmpresa(app, c.x, (trx) => comando.execute(trx))).rejects.toMatchObject(PERMISSAO_NEGADA);
    });
  });

  describe('administrador (papel admin_plataforma)', () => {
    it('registra a ação e a lê de volta', async () => {
      const id = await comoAdministrador((trx) =>
        registrarAcaoDoAdministrador(trx, {
          acao: 'empresa.suspender',
          resultado: 'sucesso',
          operador: OPERADOR,
          simulacao: true,
          empresaId: c.x,
        }),
      );
      const linha = await comoAdministrador((trx) =>
        trx.selectFrom('auditoria_administrador').selectAll().where('id', '=', id).executeTakeFirstOrThrow(),
      );
      expect(linha).toMatchObject({ operador: OPERADOR, acao: 'empresa.suspender', simulacao: true, empresa_id: c.x });
    });

    it.each([
      ['alterar a própria auditoria', sql`update auditoria_administrador set resultado = 'falha'`],
      ['apagar a própria auditoria', sql`delete from auditoria_administrador`],
      ['esvaziar a própria auditoria', sql`truncate auditoria_administrador`],
      ['ler o registro de acessos das empresas (CA17)', sql`select * from registro_acesso`],
      ['gravar no registro de acessos das empresas', sql`insert into registro_acesso (empresa_id, evento, resultado, ator_tipo) values (gen_random_uuid(), 'a.b', 'sucesso', 'sistema')`],
    ])('%s: permissão negada', async (_caso, comando) => {
      await expect(comoAdministrador((trx) => comando.execute(trx))).rejects.toMatchObject(PERMISSAO_NEGADA);
    });
  });
});

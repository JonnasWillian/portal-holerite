// Apoio dos testes de integração de contas e sessões (T3). Não entra no build (tsconfig.build.json).
// Usa o papel dono, sujeito ao RLS forçado: grava dentro de comEmpresa, na empresa certa.
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { gerarHashDeSenha } from '../contas/senha.js';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';

export interface EmpresaDeTeste {
  id: string;
  subdominio: string;
}

export function criarApoioDeContas(urlDono = process.env.DATABASE_URL_DONO as string) {
  const dono = criarKysely(urlDono, 1);
  const criadas: string[] = [];

  return {
    async empresa(prefixo: string, nome = `Empresa ${prefixo}`): Promise<EmpresaDeTeste> {
      const subdominio = `${prefixo}-${randomUUID().slice(0, 8)}`;
      const { id } = await dono.insertInto('empresa').values({ subdominio, nome }).returning('id').executeTakeFirstOrThrow();
      criadas.push(id);
      return { id, subdominio };
    },

    async situacaoDaEmpresa(empresaId: string, situacao: 'ativa' | 'suspensa'): Promise<void> {
      await dono.updateTable('empresa').set({ situacao }).where('id', '=', empresaId).execute();
    },

    async funcionario(
      empresaId: string,
      dados: { nome: string; cpf: string; matricula: string; senha: string | null; situacao?: 'ativo' | 'desativado' },
    ): Promise<string> {
      const senha_hash = dados.senha === null ? null : await gerarHashDeSenha(dados.senha);
      return comEmpresa(dono, empresaId, async (trx) => {
        const linha = await trx
          .insertInto('funcionario')
          .values({ empresa_id: empresaId, nome: dados.nome, cpf: dados.cpf, matricula: dados.matricula, senha_hash, situacao: dados.situacao ?? 'ativo' })
          .returning('id')
          .executeTakeFirstOrThrow();
        return linha.id;
      });
    },

    async rh(empresaId: string, dados: { nome: string; email: string; senha: string; situacao?: 'ativo' | 'desativado' }): Promise<string> {
      const senha_hash = await gerarHashDeSenha(dados.senha);
      return comEmpresa(dono, empresaId, async (trx) => {
        const linha = await trx
          .insertInto('usuario_rh')
          .values({ empresa_id: empresaId, nome: dados.nome, email: dados.email, senha_hash, situacao: dados.situacao ?? 'ativo' })
          .returning('id')
          .executeTakeFirstOrThrow();
        return linha.id;
      });
    },

    async situacaoDoFuncionario(empresaId: string, id: string, situacao: 'ativo' | 'desativado'): Promise<void> {
      await comEmpresa(dono, empresaId, (trx) => trx.updateTable('funcionario').set({ situacao }).where('id', '=', id).execute());
    },

    async senhaDoFuncionario(empresaId: string, id: string, senha: string): Promise<void> {
      const senha_hash = await gerarHashDeSenha(senha);
      await comEmpresa(dono, empresaId, (trx) => trx.updateTable('funcionario').set({ senha_hash }).where('id', '=', id).execute());
    },

    async vencerSessoes(empresaId: string): Promise<void> {
      await comEmpresa(dono, empresaId, (trx) =>
        trx.updateTable('sessao').set({ expira_em: sql<Date>`now() - interval '1 minute'` }).execute(),
      );
    },

    async contarSessoes(empresaId: string): Promise<number> {
      return comEmpresa(dono, empresaId, async (trx) => {
        const { n } = await trx.selectFrom('sessao').select((eb) => eb.fn.countAll<string>().as('n')).executeTakeFirstOrThrow();
        return Number(n);
      });
    },

    async fechar(): Promise<void> {
      for (const id of criadas) {
        await comEmpresa(dono, id, async (trx) => {
          await trx.deleteFrom('sessao').execute();
          await trx.deleteFrom('funcionario').execute();
          await trx.deleteFrom('usuario_rh').execute();
        });
        await sql`delete from tarefa where empresa_id = ${id}`.execute(dono);
        await dono.deleteFrom('empresa').where('id', '=', id).execute();
      }
      await dono.destroy();
    },
  };
}

export type ApoioDeContas = ReturnType<typeof criarApoioDeContas>;

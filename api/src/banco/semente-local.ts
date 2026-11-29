// Só desenvolvimento e CI: dados fictícios para testar o login em localhost.
// Uso: node dist/banco/semente-local.js   (lê DATABASE_URL_DONO, SEMENTE_RH_EMAIL e SEMENTE_SENHA)
// É idempotente: rodar de novo reativa as empresas e as contas e regrava as senhas.
// O e-mail e a senha vêm do ambiente (.env local, nunca commitado) e não aparecem na saída.
import { gerarHashDeSenha } from '../contas/senha.js';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';

/** Funcionário fictício, igual nas duas empresas (mesmo CPF e matrícula: CA15). CPF de teste. */
const FUNCIONARIO = { cpf: '11144477735', matricula: '1001' };

const EMPRESAS = [
  { subdominio: 'horizon', nome: 'Horizon', funcionario: 'Ana Exemplo', comRh: true },
  { subdominio: 'demo', nome: 'Demo', funcionario: 'Bruno Exemplo', comRh: false },
] as const;

function obrigatoria(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`Variável de ambiente obrigatória ausente: ${nome}`);
  return valor;
}

async function semear(): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('banco:semente-local não roda em produção');
  const db = criarKysely(obrigatoria('DATABASE_URL_DONO'), 1);
  const email = obrigatoria('SEMENTE_RH_EMAIL').toLowerCase();
  const senha = obrigatoria('SEMENTE_SENHA');
  try {
    for (const e of EMPRESAS) {
      const { id } = await db
        .insertInto('empresa')
        .values({ subdominio: e.subdominio, nome: e.nome })
        .onConflict((oc) => oc.column('subdominio').doUpdateSet({ nome: e.nome, situacao: 'ativa' }))
        .returning('id')
        .executeTakeFirstOrThrow();

      // Cada conta tem o seu próprio hash, com sal próprio, mesmo com a mesma senha.
      const hashFuncionario = await gerarHashDeSenha(senha);
      const hashRh = await gerarHashDeSenha(senha);
      await comEmpresa(db, id, async (trx) => {
        await trx
          .insertInto('funcionario')
          .values({ empresa_id: id, nome: e.funcionario, ...FUNCIONARIO, senha_hash: hashFuncionario })
          .onConflict((oc) =>
            oc.columns(['empresa_id', 'cpf']).doUpdateSet({ nome: e.funcionario, matricula: FUNCIONARIO.matricula, senha_hash: hashFuncionario, situacao: 'ativo' }),
          )
          .execute();
        if (e.comRh) {
          await trx
            .insertInto('usuario_rh')
            .values({ empresa_id: id, nome: 'RH de teste', email, senha_hash: hashRh })
            .onConflict((oc) => oc.columns(['empresa_id', 'email']).doUpdateSet({ senha_hash: hashRh, situacao: 'ativo' }))
            .execute();
        }
      });
      console.log(
        `${e.subdominio}: empresa ativa; funcionário matrícula ${FUNCIONARIO.matricula} (CPF de teste)` +
          (e.comRh ? '; RH com o e-mail de SEMENTE_RH_EMAIL' : ''),
      );
    }
    console.log('Senha das contas: a de SEMENTE_SENHA.');
  } finally {
    await db.destroy();
  }
}

try {
  await semear();
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
}

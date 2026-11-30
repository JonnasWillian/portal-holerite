// Só desenvolvimento e CI: dados fictícios para testar o login, a lista e o PDF em localhost.
// Uso: node dist/banco/semente-local.js   (lê DATABASE_URL_DONO, SEMENTE_RH_EMAIL e SEMENTE_SENHA)
// É idempotente: rodar de novo reativa as empresas e as contas e regrava as senhas.
// O e-mail e a senha vêm do ambiente (.env local, nunca commitado) e não aparecem na saída.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { gerarHashDeSenha } from '../contas/senha.js';
import { ArquivosNoPostgres } from '../documentos/arquivos-de-documento.js';
import { comEmpresa } from './com-empresa.js';
import { criarKysely } from './conexao.js';

/** PDFs fictícios versionados (gerados por api/semente-local/gerar-pdfs.mjs). */
const PASTA_DOS_PDFS = join(dirname(fileURLToPath(import.meta.url)), '../../semente-local/holerites');

interface HoleriteDaSemente {
  arquivo: string;
  competencia: string;
  tipo: string;
  tipoRotulo: string;
}

/** Funcionário fictício, igual nas duas empresas (mesmo CPF e matrícula: CA15). CPF de teste. */
const FUNCIONARIO = { cpf: '11144477735', matricula: '1001' };

const EMPRESAS: { subdominio: string; nome: string; funcionario: string; comRh: boolean; holerites: HoleriteDaSemente[] }[] = [
  {
    subdominio: 'horizon',
    nome: 'Horizon',
    funcionario: 'Ana Exemplo',
    comRh: true,
    holerites: [
      { arquivo: 'horizon-2026-11-mensal.pdf', competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' },
      { arquivo: 'horizon-2026-11-decimo-terceiro-1.pdf', competencia: '2026-11', tipo: 'decimo-terceiro-1', tipoRotulo: '13º salário, 1ª parcela' },
      { arquivo: 'horizon-2026-10-mensal.pdf', competencia: '2026-10', tipo: 'mensal', tipoRotulo: 'Mensal' },
    ],
  },
  {
    subdominio: 'demo',
    nome: 'Demo',
    funcionario: 'Bruno Exemplo',
    comRh: false,
    holerites: [{ arquivo: 'demo-2026-11-mensal.pdf', competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' }],
  },
];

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
      const holerites = e.holerites.map((h) => ({ ...h, conteudo: readFileSync(join(PASTA_DOS_PDFS, h.arquivo)) }));
      let novos = 0;
      await comEmpresa(db, id, async (trx) => {
        const funcionario = await trx
          .insertInto('funcionario')
          .values({ empresa_id: id, nome: e.funcionario, ...FUNCIONARIO, senha_hash: hashFuncionario })
          .onConflict((oc) =>
            oc.columns(['empresa_id', 'cpf']).doUpdateSet({ nome: e.funcionario, matricula: FUNCIONARIO.matricula, senha_hash: hashFuncionario, situacao: 'ativo' }),
          )
          .returning('id')
          .executeTakeFirstOrThrow();

        // Holerites publicados, com o PDF pela mesma interface que a carga (T8) vai usar.
        // Já existente (mesma competência e tipo) não é gravado de novo.
        for (const h of holerites) {
          const existe = await trx
            .selectFrom('documento')
            .select('id')
            .where('funcionario_id', '=', funcionario.id)
            .where('competencia', '=', h.competencia)
            .where('tipo', '=', h.tipo)
            .executeTakeFirst();
          if (existe) continue;
          const documento = await trx
            .insertInto('documento')
            .values({
              empresa_id: id,
              funcionario_id: funcionario.id,
              competencia: h.competencia,
              tipo: h.tipo,
              tipo_rotulo: h.tipoRotulo,
              sha256: createHash('sha256').update(h.conteudo).digest('hex'),
              tamanho_bytes: h.conteudo.length,
              publicado_em: sql<Date>`now()`,
            })
            .returning('id')
            .executeTakeFirstOrThrow();
          await new ArquivosNoPostgres().gravar(trx, id, documento.id, h.conteudo);
          novos++;
        }
        if (e.comRh) {
          await trx
            .insertInto('usuario_rh')
            .values({ empresa_id: id, nome: 'RH de teste', email, senha_hash: hashRh })
            .onConflict((oc) => oc.columns(['empresa_id', 'email']).doUpdateSet({ senha_hash: hashRh, situacao: 'ativo' }))
            .execute();
        }
      });
      console.log(
        `${e.subdominio}: empresa ativa; funcionário matrícula ${FUNCIONARIO.matricula} (CPF de teste), ` +
          `${holerites.length} holerite(s) fictício(s) (${novos} novo(s))` +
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

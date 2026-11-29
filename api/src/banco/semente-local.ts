// Só desenvolvimento e CI: dados fictícios para testar o login, a lista e o PDF em localhost. São os
// mesmos casos da simulação e do E2E da interface (T6), para o E2E rodar contra a API real.
// Uso: node dist/banco/semente-local.js
// Lê DATABASE_URL_DONO, SEMENTE_RH_EMAIL (RH de horizon e e-mail do funcionário 1001 de horizon),
// SEMENTE_SENHA (contas de horizon) e SEMENTE_SENHA_DEMO
// (contas de demo; se ausente, usa SEMENTE_SENHA). As senhas e o e-mail vêm do ambiente (.env local,
// nunca commitado) e não aparecem na saída.
// É idempotente: rodar de novo deixa as empresas, as contas e os holerites no mesmo estado.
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

interface FuncionarioDaSemente {
  nome: string;
  cpf: string;
  matricula: string;
  situacao: 'ativo' | 'desativado';
  holerites: HoleriteDaSemente[];
  /** Entra também com o e-mail de SEMENTE_RH_EMAIL (a conta de teste do solicitante). */
  comEmailDeTeste?: boolean;
}

interface EmpresaDaSemente {
  subdominio: string;
  nome: string;
  situacao: 'ativa' | 'suspensa';
  variavelDaSenha: 'SEMENTE_SENHA' | 'SEMENTE_SENHA_DEMO';
  comRh: boolean;
  funcionarios: FuncionarioDaSemente[];
}

// CPFs de teste (sem pessoa real). O mesmo CPF e a mesma matrícula em horizon e demo (CA15).
const EMPRESAS: EmpresaDaSemente[] = [
  {
    subdominio: 'horizon',
    nome: 'Horizon',
    situacao: 'ativa',
    variavelDaSenha: 'SEMENTE_SENHA',
    comRh: true,
    funcionarios: [
      {
        nome: 'Ana Exemplo',
        cpf: '11144477735',
        matricula: '1001',
        situacao: 'ativo',
        comEmailDeTeste: true,
        holerites: [
          { arquivo: 'horizon-2026-11-decimo-terceiro-1.pdf', competencia: '2026-11', tipo: 'decimo-terceiro-1', tipoRotulo: '13º salário – 1ª parcela' },
          { arquivo: 'horizon-2026-11-mensal.pdf', competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' },
          { arquivo: 'horizon-2025-12-decimo-terceiro-2.pdf', competencia: '2025-12', tipo: 'decimo-terceiro-2', tipoRotulo: '13º salário – 2ª parcela' },
        ],
      },
      // CA8: desativada.
      { nome: 'Caio Exemplo', cpf: '52998224725', matricula: '2002', situacao: 'desativado', holerites: [] },
      // CA9: sem holerite.
      { nome: 'Dora Exemplo', cpf: '39053344705', matricula: '3003', situacao: 'ativo', holerites: [] },
    ],
  },
  {
    subdominio: 'demo',
    nome: 'Empresa Demonstração',
    situacao: 'ativa',
    variavelDaSenha: 'SEMENTE_SENHA_DEMO',
    comRh: false,
    funcionarios: [
      {
        nome: 'Bruno Exemplo',
        cpf: '11144477735',
        matricula: '1001',
        situacao: 'ativo',
        holerites: [{ arquivo: 'demo-2026-10-mensal.pdf', competencia: '2026-10', tipo: 'mensal', tipoRotulo: 'Mensal' }],
      },
    ],
  },
  // CA16 e G-01: empresa suspensa, sem contas.
  { subdominio: 'suspensa', nome: 'Empresa Suspensa Fictícia', situacao: 'suspensa', variavelDaSenha: 'SEMENTE_SENHA', comRh: false, funcionarios: [] },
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
  const senhas = {
    SEMENTE_SENHA: obrigatoria('SEMENTE_SENHA'),
    SEMENTE_SENHA_DEMO: process.env.SEMENTE_SENHA_DEMO?.trim() || obrigatoria('SEMENTE_SENHA'),
  };
  const arquivos = new ArquivosNoPostgres();
  try {
    for (const e of EMPRESAS) {
      const { id } = await db
        .insertInto('empresa')
        .values({ subdominio: e.subdominio, nome: e.nome, situacao: e.situacao })
        .onConflict((oc) => oc.column('subdominio').doUpdateSet({ nome: e.nome, situacao: e.situacao }))
        .returning('id')
        .executeTakeFirstOrThrow();
      const senha = senhas[e.variavelDaSenha];
      let holeritesNovos = 0;

      for (const f of e.funcionarios) {
        // Cada conta tem o seu próprio hash, com sal próprio, mesmo com a mesma senha.
        const senha_hash = await gerarHashDeSenha(senha);
        const emailDoFuncionario = f.comEmailDeTeste ? email : null;
        const holerites = f.holerites.map((h) => ({ ...h, conteudo: readFileSync(join(PASTA_DOS_PDFS, h.arquivo)) }));
        await comEmpresa(db, id, async (trx) => {
          const funcionario = await trx
            .insertInto('funcionario')
            .values({ empresa_id: id, nome: f.nome, cpf: f.cpf, matricula: f.matricula, email: emailDoFuncionario, senha_hash, situacao: f.situacao })
            .onConflict((oc) =>
              oc.columns(['empresa_id', 'cpf']).doUpdateSet({ nome: f.nome, matricula: f.matricula, email: emailDoFuncionario, senha_hash, situacao: f.situacao }),
            )
            .returning('id')
            .executeTakeFirstOrThrow();

          // Holerites do funcionário fictício exatamente como na lista: tira o que sobrou de uma
          // semente anterior e grava o que falta, pela mesma interface que a carga (T8) vai usar.
          const atuais = await trx.selectFrom('documento').select(['id', 'competencia', 'tipo']).where('funcionario_id', '=', funcionario.id).execute();
          const chave = (h: { competencia: string; tipo: string }) => `${h.competencia}/${h.tipo}`;
          const desejados = new Set(holerites.map(chave));
          const sobrando = atuais.filter((d) => !desejados.has(chave(d))).map((d) => d.id);
          if (sobrando.length) await trx.deleteFrom('documento').where('id', 'in', sobrando).execute();
          const existentes = new Set(atuais.map(chave));
          for (const h of holerites.filter((h) => !existentes.has(chave(h)))) {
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
            await arquivos.gravar(trx, id, documento.id, h.conteudo);
            holeritesNovos++;
          }
        });
      }

      if (e.comRh) {
        const senha_hash = await gerarHashDeSenha(senha);
        await comEmpresa(db, id, (trx) =>
          trx
            .insertInto('usuario_rh')
            .values({ empresa_id: id, nome: 'RH de teste', email, senha_hash })
            .onConflict((oc) => oc.columns(['empresa_id', 'email']).doUpdateSet({ senha_hash, situacao: 'ativo' }))
            .execute(),
        );
      }

      const contas = e.funcionarios.map(
        (f) =>
          `${f.matricula}${f.comEmailDeTeste ? ' (também pelo e-mail de SEMENTE_RH_EMAIL)' : ''}` +
          `${f.situacao === 'desativado' ? ' (desativada)' : ''}: ${f.holerites.length} holerite(s)`,
      );
      console.log(
        `${e.subdominio}: empresa ${e.situacao}` +
          (contas.length ? `; funcionários ${contas.join(', ')} (${holeritesNovos} novo(s)); senha de ${e.variavelDaSenha}` : '') +
          (e.comRh ? '; RH com o e-mail de SEMENTE_RH_EMAIL' : ''),
      );
    }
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

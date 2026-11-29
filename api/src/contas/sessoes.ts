import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Banco, type Trx } from '../banco/index.js';
import { normalizarEmail, normalizarIdentificador } from './identificador.js';
import { conferirSenha } from './senha.js';

/** Duração da sessão, num único ponto. Sem renovação automática por enquanto. */
export const SESSAO_HORAS = 12;

export type TipoDeConta = 'funcionario' | 'rh';

export interface Sessao {
  tipo: TipoDeConta;
  nome: string;
  funcionarioId: string | null;
  usuarioRhId: string | null;
}

export type ResultadoDeEntrada =
  | { resultado: 'ok'; token: string; conta: { tipo: TipoDeConta; nome: string } }
  | { resultado: 'credenciais_invalidas' }
  | { resultado: 'conta_desativada' };

export type ResultadoDaSessao = { resultado: 'ok'; sessao: Sessao } | { resultado: 'ausente' | 'conta_desativada' };

interface Conta {
  id: string;
  nome: string;
  senha_hash: string | null;
  situacao: 'ativo' | 'desativado';
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Contas e sessões por empresa (ADR-011). Tudo roda dentro de comEmpresa, com a empresa do endereço:
 * a conta e a sessão de outra empresa não existem para esta requisição.
 */
@Injectable()
export class Sessoes {
  constructor(private readonly banco: Banco) {}

  async entrarFuncionario(empresaId: string, identificador: string, senha: string): Promise<ResultadoDeEntrada> {
    const id = normalizarIdentificador(identificador);
    return this.banco.comEmpresa(empresaId, async (trx) => {
      let conta: Conta | undefined;
      if (id?.email) {
        // E-mail é único dentro da empresa: no máximo uma conta.
        conta = await trx
          .selectFrom('funcionario')
          .select(['id', 'nome', 'senha_hash', 'situacao'])
          .where('email', '=', id.email)
          .executeTakeFirst();
      } else if (id) {
        const { cpf, matricula } = id;
        const candidatas = await trx
          .selectFrom('funcionario')
          .select(['id', 'nome', 'senha_hash', 'situacao', 'cpf'])
          .where((eb) => (cpf ? eb.or([eb('cpf', '=', cpf), eb('matricula', '=', matricula)]) : eb('matricula', '=', matricula)))
          .execute();
        // Se o texto casar com o CPF de uma conta e a matrícula de outra, vale o CPF.
        conta = candidatas.find((c) => c.cpf === cpf) ?? candidatas[0];
      }
      return this.concluirEntrada(trx, empresaId, 'funcionario', conta, senha);
    });
  }

  async entrarRh(empresaId: string, emailDigitado: string, senha: string): Promise<ResultadoDeEntrada> {
    const email = normalizarEmail(emailDigitado);
    return this.banco.comEmpresa(empresaId, async (trx) => {
      const conta = email
        ? await trx
            .selectFrom('usuario_rh')
            .select(['id', 'nome', 'senha_hash', 'situacao'])
            .where('email', '=', email)
            .executeTakeFirst()
        : undefined;
      return this.concluirEntrada(trx, empresaId, 'rh', conta, senha);
    });
  }

  /**
   * Ordem do parecer do Tech Lead (S-3): senha errada ou conta inexistente dão a mesma resposta, com
   * o Argon2 rodando nos dois casos; só com a senha certa a conta desativada recebe a mensagem
   * própria, sem sessão. O bloqueio por tentativas (CA5) entra na T13.
   */
  private async concluirEntrada(
    trx: Trx,
    empresaId: string,
    tipo: TipoDeConta,
    conta: Conta | undefined,
    senha: string,
  ): Promise<ResultadoDeEntrada> {
    const senhaConfere = await conferirSenha(senha, conta?.senha_hash ?? null);
    if (!conta || !senhaConfere) return { resultado: 'credenciais_invalidas' };
    if (conta.situacao !== 'ativo') return { resultado: 'conta_desativada' };

    const token = randomBytes(32).toString('base64url');
    await trx
      .insertInto('sessao')
      .values({
        empresa_id: empresaId,
        token_hash: hashDoToken(token),
        tipo,
        funcionario_id: tipo === 'funcionario' ? conta.id : null,
        usuario_rh_id: tipo === 'rh' ? conta.id : null,
        expira_em: sql<Date>`now() + make_interval(hours => ${SESSAO_HORAS})`,
      })
      .execute();
    return { resultado: 'ok', token, conta: { tipo, nome: conta.nome } };
  }

  /** Sessão do cookie, na empresa do endereço. Conta desativada encerra a sessão na hora (CA8). */
  async sessaoDoToken(empresaId: string, token: string | null): Promise<ResultadoDaSessao> {
    if (!token || !TOKEN.test(token)) return { resultado: 'ausente' };
    return this.banco.comEmpresa(empresaId, async (trx) => {
      const linha = await trx
        .selectFrom('sessao as s')
        .leftJoin('funcionario as f', (j) => j.onRef('f.empresa_id', '=', 's.empresa_id').onRef('f.id', '=', 's.funcionario_id'))
        .leftJoin('usuario_rh as r', (j) => j.onRef('r.empresa_id', '=', 's.empresa_id').onRef('r.id', '=', 's.usuario_rh_id'))
        .select(['s.tipo', 's.funcionario_id', 's.usuario_rh_id', 'f.nome as nome_f', 'f.situacao as sit_f', 'r.nome as nome_r', 'r.situacao as sit_r'])
        .where('s.token_hash', '=', hashDoToken(token))
        .where('s.expira_em', '>', sql<Date>`now()`)
        .executeTakeFirst();
      if (!linha) return { resultado: 'ausente' as const };
      const situacao = linha.tipo === 'funcionario' ? linha.sit_f : linha.sit_r;
      if (situacao !== 'ativo') {
        await trx.deleteFrom('sessao').where('token_hash', '=', hashDoToken(token)).execute();
        return { resultado: 'conta_desativada' as const };
      }
      return {
        resultado: 'ok' as const,
        sessao: {
          tipo: linha.tipo,
          nome: (linha.tipo === 'funcionario' ? linha.nome_f : linha.nome_r) as string,
          funcionarioId: linha.funcionario_id,
          usuarioRhId: linha.usuario_rh_id,
        },
      };
    });
  }

  async encerrar(empresaId: string, token: string | null): Promise<void> {
    if (!token || !TOKEN.test(token)) return;
    await this.banco.comEmpresa(empresaId, (trx) =>
      trx.deleteFrom('sessao').where('token_hash', '=', hashDoToken(token)).execute(),
    );
  }
}

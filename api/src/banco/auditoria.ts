import { type Kysely, sql, type Transaction } from 'kysely';
import type { Trx } from './com-empresa.js';
import { EMPRESA_DA_TRANSACAO } from './isolamento.js';
import type { ResultadoDeAuditoria, Tabelas, TipoDeAtor } from './tabelas.js';

/** "recurso.acao", em minúsculas, como `sessao.entrada` ou `documento.download`. */
const NOME_DE_EVENTO = /^[a-z][a-z0-9_]{0,40}(\.[a-z][a-z0-9_]{0,40}){1,3}$/;
const TIPO_DE_ALVO = /^[a-z][a-z0-9_]{0,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIPOS_DE_ATOR: readonly TipoDeAtor[] = ['funcionario', 'rh', 'administrador', 'sistema', 'anonimo'];
const RESULTADOS: readonly ResultadoDeAuditoria[] = ['sucesso', 'falha'];

export class RegistroDeAuditoriaInvalidoError extends Error {
  constructor(campo: string) {
    super(`Registro de auditoria inválido: ${campo}`);
    this.name = 'RegistroDeAuditoriaInvalidoError';
  }
}

/** Só ids e códigos. Não há campo de texto livre: CPF, nome e e-mail nunca entram na auditoria. */
export interface NovoRegistroDeAcesso {
  evento: string;
  resultado: ResultadoDeAuditoria;
  /** `funcionario` e `rh` exigem o id da conta; `anonimo` serve para tentativa sem conta conhecida. */
  ator: { tipo: TipoDeAtor; id?: string | null };
  alvo?: { tipo: string; id: string } | null;
  /** IP de origem da requisição, quando houver. */
  ip?: string | null;
}

export interface NovaAcaoDoAdministrador {
  acao: string;
  resultado: ResultadoDeAuditoria;
  /** Quem disparou o comando (o login do operador). */
  operador: string;
  simulacao: boolean;
  empresaId?: string | null;
}

function exigir(condicao: boolean, campo: string): void {
  if (!condicao) throw new RegistroDeAuditoriaInvalidoError(campo);
}

function exigirUuidOuNulo(valor: string | null | undefined, campo: string): void {
  exigir(valor == null || (typeof valor === 'string' && UUID.test(valor)), campo);
}

export function validarRegistroDeAcesso(r: NovoRegistroDeAcesso): void {
  exigir(typeof r.evento === 'string' && NOME_DE_EVENTO.test(r.evento), 'evento');
  exigir(RESULTADOS.includes(r.resultado), 'resultado');
  exigir(TIPOS_DE_ATOR.includes(r.ator?.tipo), 'ator.tipo');
  exigirUuidOuNulo(r.ator.id, 'ator.id');
  exigir(!['funcionario', 'rh'].includes(r.ator.tipo) || !!r.ator.id, 'ator.id');
  if (r.alvo) {
    exigir(typeof r.alvo.tipo === 'string' && TIPO_DE_ALVO.test(r.alvo.tipo), 'alvo.tipo');
    exigir(typeof r.alvo.id === 'string' && UUID.test(r.alvo.id), 'alvo.id');
  }
}

export function validarAcaoDoAdministrador(a: NovaAcaoDoAdministrador): void {
  exigir(typeof a.acao === 'string' && NOME_DE_EVENTO.test(a.acao), 'acao');
  exigir(RESULTADOS.includes(a.resultado), 'resultado');
  exigir(typeof a.operador === 'string' && a.operador.trim().length > 0 && a.operador.length <= 100, 'operador');
  exigir(typeof a.simulacao === 'boolean', 'simulacao');
  exigirUuidOuNulo(a.empresaId, 'empresaId');
}

/**
 * Grava um registro de acesso na empresa da transação (CA10). Só inclui: o app não tem UPDATE nem
 * DELETE na tabela. A empresa não é parâmetro; vem da transação, como em `enfileirarTarefa`, então
 * não dá para registrar em outra empresa. A data é a do banco.
 *
 * O registro faz parte da transação: se ela for desfeita, ele também é. Para registrar uma falha
 * (como uma senha errada), grave numa transação que termine sem lançar erro.
 */
export async function registrarAcesso(trx: Trx, registro: NovoRegistroDeAcesso): Promise<string> {
  validarRegistroDeAcesso(registro);
  const { rows } = await sql<{ id: string }>`
    insert into registro_acesso (empresa_id, evento, resultado, ator_tipo, ator_id, alvo_tipo, alvo_id, ip)
    values (${sql.raw(EMPRESA_DA_TRANSACAO)}, ${registro.evento}, ${registro.resultado}, ${registro.ator.tipo},
      ${registro.ator.id ?? null}, ${registro.alvo?.tipo ?? null}, ${registro.alvo?.id ?? null}, ${registro.ip ?? null})
    returning id`.execute(trx);
  return rows[0].id;
}

/** Conexão com o papel admin_plataforma (comandos do administrador, T20). */
export type ExecutorDoAdministrador = Kysely<Tabelas> | Transaction<Tabelas>;

/**
 * Grava um comando do administrador na auditoria da plataforma (ADR-007). Só inclui, e só o papel
 * admin_plataforma tem permissão: o app nem enxerga a tabela. Registre também a simulação.
 */
export async function registrarAcaoDoAdministrador(
  db: ExecutorDoAdministrador,
  acao: NovaAcaoDoAdministrador,
): Promise<string> {
  validarAcaoDoAdministrador(acao);
  const { id } = await db
    .insertInto('auditoria_administrador')
    .values({
      operador: acao.operador.trim(),
      acao: acao.acao,
      resultado: acao.resultado,
      simulacao: acao.simulacao,
      empresa_id: acao.empresaId ?? null,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}
